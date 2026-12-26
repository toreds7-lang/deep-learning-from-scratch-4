"""[보충] 6.3절 오프-정책 SARSA

행동 정책 b(ε-탐욕)로 움직이면서 대상 정책 pi(탐욕)를 배웁니다.
다음 행동 A'를 b가 골랐으므로 가중치 ρ = pi(A'|S') / b(A'|S')로 보정합니다(식 6.13).
ρ가 가질 수 있는 값은 거의 둘뿐입니다.
- 다음 행동이 탐욕 행동이면 1 / 0.925 = 1.081. 목표를 조금 부풀립니다.
- 다음 행동이 탐색 행동이면 0. 목표가 통째로 0이 되어 Q가 한 번에 뚝 떨어집니다.

예측해 보기: 온-정책 SARSA보다 Q 값이 고를까요, 들쭉날쭉할까요?
"""
if '__file__' in globals():
    import os, sys
    sys.path.append(os.path.join(os.path.dirname(__file__), '..'))
from collections import defaultdict, deque
import numpy as np
from common.gridworld import GridWorld
from common.check import check_q  # [보충] 정답과 비교하는 도구
from common.utils import greedy_probs


class SarsaOffPolicyAgent:
    def __init__(self):
        self.gamma = 0.9
        self.alpha = 0.8
        self.epsilon = 0.1
        self.action_size = 4

        random_actions = {0: 0.25, 1: 0.25, 2: 0.25, 3: 0.25}
        self.pi = defaultdict(lambda: random_actions)
        self.b = defaultdict(lambda: random_actions)
        self.Q = defaultdict(lambda: 0)
        self.memory = deque(maxlen=2)

    def get_action(self, state):
        action_probs = self.b[state]  # 행동 정책에서 가져옴
        actions = list(action_probs.keys())
        probs = list(action_probs.values())
        return np.random.choice(actions, p=probs)

    def reset(self):
        self.memory.clear()

    def update(self, state, action, reward, done):
        self.memory.append((state, action, reward, done))
        if len(self.memory) < 2:
            return

        state, action, reward, done = self.memory[0]
        next_state, next_action, _, _ = self.memory[1]

        if done:
            next_q = 0
            rho = 1
        else:
            next_q = self.Q[next_state, next_action]
            rho = self.pi[next_state][next_action] / self.b[next_state][next_action]  # 가중치 rho 계산

        # rho로 TD 목표 보정
        target = rho * (reward + self.gamma * next_q)
        self.Q[state, action] += (target - self.Q[state, action]) * self.alpha

        # 각각의 정책 개선
        self.pi[state] = greedy_probs(self.Q, state, 0)
        self.b[state] = greedy_probs(self.Q, state, self.epsilon)


env = GridWorld()
agent = SarsaOffPolicyAgent()

episodes = 10000
for episode in range(episodes):
    state = env.reset()
    agent.reset()

    while True:
        action = agent.get_action(state)
        next_state, reward, done = env.step(action)

        agent.update(state, action, reward, done)

        if done:
            agent.update(next_state, None, None, None)
            break
        state = next_state

# [보충] 정답과 비교. ρ 때문에 실행할 때마다 크게 다름: 20번 실행했을 때 시작 칸의 최대 Q가 0.05~0.90이었음(정답 0.656)
check_q(agent.Q, env, agent.gamma)

# [그림 6-9] 오프-정책 SARSA로 얻은 결과
env.render_q(agent.Q)
