"""예시: 경험 재생을 쓰되, 목표를 몬테카를로 수익으로 바꿨습니다(5장 + 8장). 상대는 무작위입니다.

신경망이 짐작한 Q 값을 목표로 쓰지 않으므로 Q 값이 부풀지 않습니다. 목표 신경망도 필요 없습니다.
"""
import random
from collections import deque
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
import torch.optim as optim

from gomoku import ACTIONS, Gomoku

ABOUT = "경험 재생 + 몬테카를로 목표"  # 대회 화면에 나오는 한 줄 소개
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
        self.episode = []
        self.epsilon = 0.1

        self.qnet = QNet()
        if weights is not None:
            self.qnet.load_state_dict(torch.load(weights, map_location="cpu", weights_only=True))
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

    def update(self, state, action, reward, done):
        self.episode.append((state, action))
        if done:  # 판이 끝나면 결과를 거꾸로 전해서 각 수의 수익 G를 구합니다
            G = reward
            for s, a in reversed(self.episode):
                self.buffer.append((s, a, G))
                G *= self.gamma
            self.episode = []
        if len(self.buffer) < 1000:
            return

        s, a, G = zip(*random.sample(self.buffer, self.batch_size))
        s = torch.tensor(np.stack(s), dtype=torch.float32).flatten(1)
        target = torch.tensor(G, dtype=torch.float32)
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

            agent.update(state, action, reward, done)
            state = next_state

        results.append(reward > 0)
        if episode % 1000 == 0:
            print(f"{episode}판 | 최근 1000판 승률 {np.mean(results[-1000:]):.1%}")

    torch.save(agent.qnet.state_dict(), WEIGHTS)
    print(f"저장했습니다: {WEIGHTS}")


if __name__ == "__main__":
    train()
