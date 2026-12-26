"""[보충] 부록 A 오프-정책 몬테카를로법

정책의 역할을 둘로 나눕니다.
- 대상 정책 pi: 배우려는 정책. 탐색이 필요 없으니 완전한 탐욕 정책(ε = 0)
- 행동 정책 b : 실제로 움직이는 정책. 여러 행동을 해 봐야 하니 ε-탐욕 정책
행동은 b가 했는데 배우려는 것은 pi의 가치이므로 중요도 샘플링의 가중치 ρ로 보정합니다.

예측해 보기: 이 환경에서 받을 수 있는 가장 큰 수익은 1입니다. 학습된 Q 값도 모두 1 이하일까요?
주의: 책의 update()는 ρ를 *=로 누적해서 Q 값이 정답과 어긋납니다. 파일 끝에서 고친 코드와 비교합니다.
"""
import os, sys; sys.path.append(os.path.join(os.path.dirname(__file__), '..'))  # for importing the parent dirs
from collections import defaultdict
import numpy as np
from common.gridworld import GridWorld
from common.check import check_q  # [보충] 정답과 비교하는 도구
from common.utils import greedy_probs


class McOffPolicyAgent:
    def __init__(self):
        self.gamma = 0.9
        self.epsilon = 0.1
        self.alpha = 0.2
        self.action_size = 4

        random_actions = {0: 0.25, 1: 0.25, 2: 0.25, 3: 0.25}
        self.pi = defaultdict(lambda: random_actions)
        self.b = defaultdict(lambda: random_actions)
        self.Q = defaultdict(lambda: 0)
        self.memory = []

    def get_action(self, state):
        action_probs = self.b[state]
        actions = list(action_probs.keys())
        probs = list(action_probs.values())
        return np.random.choice(actions, p=probs)

    def add(self, state, action, reward):
        data = (state, action, reward)
        self.memory.append(data)

    def reset(self):
        self.memory.clear()

    def update(self):
        G = 0
        rho = 1

        for data in reversed(self.memory):
            state, action, reward = data
            key = (state, action)

            G = self.gamma * rho * G + reward
            self.Q[key] += (G - self.Q[key]) * self.alpha
            rho *= self.pi[state][action] / self.b[state][action]

            self.pi[state] = greedy_probs(self.Q, state, epsilon=0)
            self.b[state] = greedy_probs(self.Q, state, self.epsilon)


env = GridWorld()
agent = McOffPolicyAgent()

episodes = 10000
for episode in range(episodes):
    state = env.reset()
    agent.reset()

    while True:
        action = agent.get_action(state)
        next_state, reward, done = env.step(action)

        agent.add(state, action, reward)
        if done:
            agent.update()
            break

        state = next_state

check_q(agent.Q, env, agent.gamma)  # [보충] 4장의 방법으로 구한 정답과 비교
env.render_q(agent.Q)


# [보충] 책의 코드와 고친 코드의 비교 (10초쯤 걸림)
# G에는 이미 뒤쪽 행동들의 ρ가 곱해져 있는데 ρ까지 누적하면 같은 비율이 여러 번 곱해짐.
# 한 번만 곱하려면 ρ에는 '바로 다음 행동의 비율'만 있어야 함
class McOffPolicyAgentFixed(McOffPolicyAgent):
    def update(self):
        G, ratio = 0, 1
        for s, a, r in reversed(self.memory):
            G = self.gamma * ratio * G + r
            self.Q[s, a] += (G - self.Q[s, a]) * self.alpha
            ratio = self.pi[s][a] / self.b[s][a]  # ★ 누적하지 않음 (*= 가 아니라 =)
            self.pi[s] = greedy_probs(self.Q, s, epsilon=0)
            self.b[s] = greedy_probs(self.Q, s, self.epsilon)


def start_q_history(agent):  # 학습하면서 시작 칸의 최대 Q 값을 기록
    history = []
    for _ in range(episodes):
        s, done = env.reset(), False
        agent.reset()
        while not done:
            a = agent.get_action(s)
            s2, r, done = env.step(a)
            agent.add(s, a, r)
            s = s2
        agent.update()
        history.append(max(agent.Q[env.start_state, a] for a in range(4)))
    return np.array(history)


import matplotlib.pyplot as plt
from common.utils import moving_average
print('시작 칸의 최대 Q 값, 뒤쪽 절반의 에피소드 (정답 0.656)')
for name, label, agent_class in [('책의 코드  ', 'book code', McOffPolicyAgent), ('고친 코드  ', 'fixed', McOffPolicyAgentFixed)]:
    history = start_q_history(agent_class())
    print(f'{name} 평균: {history[episodes // 2:].mean():.3f}   최대: {history[episodes // 2:].max():.3f}')
    plt.plot(moving_average(history, 100), label=label)
plt.axhline(0.9 ** 4, color='#444444', ls='--', label='optimal value')
plt.xlabel('Episode')
plt.ylabel('max Q at start (average of last 100)')
plt.legend()
plt.show()
# 고친 뒤에도 출렁이는 것은 중요도 샘플링의 분산 때문. 6장의 Q 러닝은 ρ를 아예 쓰지 않아 이 문제를 피함
