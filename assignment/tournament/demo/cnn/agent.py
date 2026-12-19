"""참고 답안: CNN과 자기 대국으로 학습한 DQN. 학생에게 나누어 주지 마세요.

기본 에이전트에서 바꾼 것
  1. 상대: 무작위 → 절반은 자기 자신, 절반은 규칙 봇. 다음 상태는 이제 상대의 차례입니다.
     상대의 최선은 나의 최악이므로 목표의 부호가 바뀝니다.
         target = -gamma * max Q(next_state)
  2. 목표: 위의 TD 목표와 판이 끝난 뒤 계산한 몬테카를로 수익을 반씩 섞습니다.
     TD만 쓰면 Q 값이 부풀기 쉽고, 몬테카를로만 쓰면 무작위로 둔 수의 영향을 크게 받습니다.
  3. 신경망: 완전 연결 → CNN. 판 전체의 최댓값을 모든 칸에 나누어 주어 먼 곳의 위협도 보게 합니다.
  4. 8장의 경험 재생과 목표 신경망
  5. 데이터: 판을 돌리고 뒤집어서 늘립니다.
  6. 속도: 64판을 동시에 두며 신경망 계산을 한 번에 묶습니다.
"""
import copy
import importlib.util
import sys
import time
from pathlib import Path

import gomoku
import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
from gomoku import ACTIONS, SIZE, Gomoku

ABOUT = "CNN + 자기 대국 DQN"
WEIGHTS = Path(__file__).with_name("weights.pt")


class QNet(nn.Module):
    def __init__(self, ch=32):
        super().__init__()
        self.c1 = nn.Conv2d(3, ch, 5, padding=2)
        self.c2 = nn.Conv2d(ch, ch, 3, padding=1)
        self.c3 = nn.Conv2d(ch * 2, ch, 3, padding=1)
        self.c4 = nn.Conv2d(ch * 2, ch, 3, padding=1)
        self.out = nn.Conv2d(ch, 1, 1)

    def forward(self, x):
        x = F.relu(self.c1(x))
        x = F.relu(self.c2(x)) + x
        x = F.relu(self.c3(with_global(x))) + x
        x = F.relu(self.c4(with_global(x))) + x
        return torch.tanh(self.out(x)).flatten(1)  # 수익이 -1~1이므로 Q 값도 그 안에 둡니다


def with_global(x):
    """칸마다 판 전체의 최댓값을 덧붙입니다."""
    return torch.cat([x, x.amax((2, 3), keepdim=True).expand_as(x)], dim=1)


def to_tensor(states):
    """(N, 9, 9) → (N, 3, 9, 9): 내 돌, 상대 돌, 판 안쪽 표시"""
    s = torch.as_tensor(np.asarray(states), dtype=torch.float32).reshape(-1, SIZE, SIZE)
    return torch.stack([(s == 1).float(), (s == -1).float(), torch.ones_like(s)], dim=1)


class Agent:
    def __init__(self, weights=None):
        self.qnet = QNet()
        if weights is not None:
            self.qnet.load_state_dict(torch.load(weights, map_location="cpu", weights_only=True))

    def q_values(self, states):
        with torch.no_grad():
            qs = self.qnet(to_tensor(states)).numpy()
        qs[np.asarray(states).reshape(len(qs), -1) != 0] = -np.inf
        return qs

    def act(self, state):
        return int(self.q_values(state[None])[0].argmax())


class ReplayBuffer:
    def __init__(self, size):
        self.s, self.ns = np.zeros((2, size, SIZE, SIZE), np.int8)
        self.a, self.g, self.d = np.zeros(size, np.int64), np.zeros(size, np.float32), np.zeros(size, bool)
        self.size, self.n, self.i = size, 0, 0

    def add(self, s, a, g, ns, d):
        i = self.i
        self.s[i], self.a[i], self.g[i], self.ns[i], self.d[i] = s, a, g, ns, d
        self.i, self.n = (i + 1) % self.size, min(self.n + 1, self.size)

    def sample(self, batch):
        idx = np.random.randint(self.n, size=batch)
        s, ns = self.s[idx], self.ns[idx]
        # 묶음마다 무작위로 돌리고 뒤집습니다. 행동의 자리도 똑같이 옮깁니다.
        k = np.random.randint(4)
        where = np.rot90(np.arange(ACTIONS).reshape(SIZE, SIZE), k)
        s, ns = np.rot90(s, k, (1, 2)), np.rot90(ns, k, (1, 2))
        if np.random.rand() < 0.5:
            s, ns, where = s[:, :, ::-1], ns[:, :, ::-1], where[:, ::-1]
        moved = np.empty(ACTIONS, np.int64)
        moved[where.reshape(-1)] = np.arange(ACTIONS)
        return s.copy(), moved[self.a[idx]], self.g[idx], ns.copy(), self.d[idx]


def rule_bot():
    path = Path(gomoku.__file__).parent / "bots" / "rule" / "agent.py"
    spec = importlib.util.spec_from_file_location("rule_bot", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module.Agent()


def train(minutes=20, envs=64, batch=256, gamma=0.97):
    agent, bot = Agent(), rule_bot()
    target_net = copy.deepcopy(agent.qnet)
    optimizer = torch.optim.Adam(agent.qnet.parameters(), lr=1e-3)
    buffer = ReplayBuffer(60000)
    games = [Gomoku() for _ in range(envs)]
    episodes = [[] for _ in range(envs)]
    states = np.stack([g.state() for g in games])
    begin, step, lengths, losses = time.time(), 0, [], []

    while (progress := (time.time() - begin) / 60 / minutes) < 1:
        epsilon = max(0.05, 0.5 * (1 - progress * 2))
        for group in optimizer.param_groups:
            group["lr"] = 1e-3 * (1 - progress) + 1e-5

        # 64판에서 한 수씩 둡니다.
        actions = agent.q_values(states).argmax(1)
        for i, g in enumerate(games):
            bots_turn = i < envs // 2 and g.turn == (1 if i % 2 else -1)
            if len(episodes[i]) < 2 or np.random.rand() < (0.1 if bots_turn else epsilon):
                action = np.random.choice(g.legal_actions())  # 첫 두 수는 무작위로 두어 여러 모양을 겪습니다
            else:
                action = bot.act(states[i]) if bots_turn else actions[i]
            next_state, reward, done = g.step(action)
            episodes[i].append((states[i].copy(), action, next_state, done))
            if done:  # 판의 결과를 거꾸로 전합니다. 한 수마다 입장이 바뀌므로 부호도 바뀝니다
                G = reward
                for s, a, ns, d in reversed(episodes[i]):
                    buffer.add(s, a, G, ns, d)
                    G = -gamma * G
                lengths.append(len(episodes[i]))
                episodes[i] = []
                next_state = g.reset()
            states[i] = next_state

        step += 1
        if buffer.n < 5000:
            continue
        s, a, G, ns, d = buffer.sample(batch)
        G, d = torch.as_tensor(G), torch.as_tensor(d)
        with torch.no_grad():
            next_qs = target_net(to_tensor(ns))
            next_qs[torch.as_tensor(ns.reshape(batch, -1) != 0)] = -10
            td = torch.where(d, G, -gamma * next_qs.max(1).values.clamp(min=-1))
        q = agent.qnet(to_tensor(s))[torch.arange(batch), torch.as_tensor(a)]
        loss = F.mse_loss(q, 0.5 * td + 0.5 * G)
        optimizer.zero_grad()
        loss.backward()
        optimizer.step()
        losses.append(loss.item())
        if step % 300 == 0:
            target_net.load_state_dict(agent.qnet.state_dict())
        if step % 1000 == 0:
            print(f"{progress:4.0%} | {len(lengths)}판 | 최근 평균 {np.mean(lengths[-500:]):.0f}수 | 손실 {np.mean(losses[-1000:]):.3f}", flush=True)
            torch.save(agent.qnet.state_dict(), WEIGHTS)

    torch.save(agent.qnet.state_dict(), WEIGHTS)
    print(f"저장했습니다: {WEIGHTS}")


if __name__ == "__main__":
    train(float(sys.argv[1]) if len(sys.argv) > 1 else 20)
