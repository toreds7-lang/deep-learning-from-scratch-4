"""예시: 기본 에이전트에 8장의 경험 재생과 목표 신경망을 더했습니다. 상대는 그대로 무작위입니다."""
import copy
import random
from collections import deque
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
import torch.optim as optim

from gomoku import ACTIONS, Gomoku

ABOUT = "경험 재생 + 목표 신경망"  # 대회 화면에 나오는 한 줄 소개
WEIGHTS = Path(__file__).with_name("weights.pt")


class QNet(nn.Module):
    def __init__(self):
        super().__init__()
        self.l1 = nn.Linear(ACTIONS, 128)
        self.l2 = nn.Linear(128, ACTIONS)

    def forward(self, x):
        x = F.relu(self.l1(x))
        return self.l2(x)


def to_tensor(state):
    """9×9 배열을 신경망 입력(1×81)으로 바꿉니다."""
    return torch.tensor(state, dtype=torch.float32).reshape(1, -1)


class Agent:
    def __init__(self, weights=None):
        self.gamma = 0.95
        self.lr = 0.0005
        self.batch_size = 32
        self.buffer = deque(maxlen=20000)
        self.epsilon = 0.1

        self.qnet = QNet()
        if weights is not None:
            self.qnet.load_state_dict(torch.load(weights, map_location="cpu", weights_only=True))
        self.qnet_target = copy.deepcopy(self.qnet)
        self.optimizer = optim.Adam(self.qnet.parameters(), lr=self.lr)

    def act(self, state):
        """Q 값이 가장 큰 빈칸에 둡니다. 대회에서 호출됩니다."""
        with torch.no_grad():
            qs = self.qnet(to_tensor(state))[0].numpy()
        qs[state.reshape(-1) != 0] = -np.inf  # 돌이 있는 자리는 제외
        return int(qs.argmax())

    # ── 여기부터는 학습할 때만 씁니다 ──
    def get_action(self, state):
        """ε-탐욕 정책"""
        if np.random.rand() < self.epsilon:
            return int(np.random.choice(np.flatnonzero(state.reshape(-1) == 0)))
        return self.act(state)

    def update(self, state, action, reward, next_state, done):
        self.buffer.append((state, action, reward, next_state, done))
        if len(self.buffer) < 1000:
            return
        s, a, r, ns, d = zip(*random.sample(self.buffer, self.batch_size))
        s, ns = (torch.tensor(np.stack(x), dtype=torch.float32).flatten(1) for x in (s, ns))
        with torch.no_grad():
            next_qs = self.qnet_target(ns)
            next_qs[ns != 0] = -torch.inf
            next_q = next_qs.max(1).values
        next_q[torch.tensor(d)] = 0.0
        target = torch.tensor(r, dtype=torch.float32) + self.gamma * next_q
        q = self.qnet(s)[torch.arange(self.batch_size), torch.tensor(a)]
        loss = F.mse_loss(q, target)

        self.optimizer.zero_grad()
        loss.backward()
        self.optimizer.step()


def random_action(env):
    return int(np.random.choice(env.legal_actions()))


def train(episodes=10000):
    env = Gomoku()
    agent = Agent()
    results = []

    for episode in range(1, episodes + 1):
        state = env.reset()
        done = False
        if episode % 2 == 0:  # 짝수 판은 상대가 흑
            state, _, _ = env.step(random_action(env))

        while not done:
            action = agent.get_action(state)
            next_state, reward, done = env.step(action)
            if not done:  # 상대가 둔 뒤의 판이 나의 다음 상태
                next_state, opponent_reward, done = env.step(random_action(env))
                reward = -opponent_reward

            agent.update(state, action, reward, next_state, done)
            state = next_state

        results.append(reward > 0)
        if episode % 20 == 0:
            agent.qnet_target.load_state_dict(agent.qnet.state_dict())
        if episode % 1000 == 0:
            print(f"{episode}판 | 최근 1000판 승률 {np.mean(results[-1000:]):.1%}")

    torch.save(agent.qnet.state_dict(), WEIGHTS)
    print(f"저장했습니다: {WEIGHTS}")


if __name__ == "__main__":
    train()
