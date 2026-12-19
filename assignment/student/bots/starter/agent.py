"""오목 에이전트 — 이 파일을 개선하세요.

지금은 7장의 Q 러닝(신경망)을 오목에 그대로 옮긴 가장 단순한 버전입니다.
무작위로 두는 상대와 1만 판을 두면서 배웁니다.

    python agent.py        학습하고 weights.pt에 저장
    python check.py        실력 확인, 제출 파일 만들기

대회 프로그램이 쓰는 것은 아래 두 가지뿐입니다. 이름과 입출력은 바꾸지 마세요.
    Agent(weights)      weights는 weights.pt의 경로. None이면 학습하지 않은 상태
    agent.act(state)    9×9 배열을 받아 둘 자리(0~80)를 반환
"""
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
import torch.optim as optim

from gomoku import ACTIONS, Gomoku

ABOUT = "기본 Q 러닝"  # 대회 화면에 나오는 한 줄 소개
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
        self.lr = 0.01
        self.epsilon = 0.1

        self.qnet = QNet()
        if weights is not None:
            self.qnet.load_state_dict(torch.load(weights, map_location="cpu", weights_only=True))
        self.optimizer = optim.SGD(self.qnet.parameters(), lr=self.lr)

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
        next_q = 0.0
        if not done:
            with torch.no_grad():
                next_qs = self.qnet(to_tensor(next_state))[0]
            next_qs[torch.tensor(next_state.reshape(-1) != 0)] = -torch.inf
            next_q = next_qs.max().item()

        target = torch.tensor(reward + self.gamma * next_q)
        q = self.qnet(to_tensor(state))[0, action]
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
        if episode % 1000 == 0:
            print(f"{episode}판 | 최근 1000판 승률 {np.mean(results[-1000:]):.1%}")

    torch.save(agent.qnet.state_dict(), WEIGHTS)
    print(f"저장했습니다: {WEIGHTS}")


if __name__ == "__main__":
    train()
