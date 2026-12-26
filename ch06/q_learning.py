"""[보충] 6.4절 Q 러닝

다음 행동을 샘플링하지 않고, 다음 상태에서 Q가 가장 큰 값을 씁니다(식 6.14).
    Q(S, A) += α { R + γ max_a Q(S', a) - Q(S, A) }
다음 행동이 무엇이든 목표가 같으므로 중요도 샘플링(ρ) 없이도 오프-정책으로 배울 수 있습니다.
SARSA는 벨만 방정식, Q 러닝은 벨만 최적 방정식(4장의 가치 반복법)에 바탕을 둡니다.

예측해 보기: 시작 칸에서 목표까지 5걸음이고 할인율은 0.9입니다. 시작 칸 (2, 0)의 최대 Q 값은 얼마가 될까요?
"""
import os, sys; sys.path.append(os.path.join(os.path.dirname(__file__), '..'))  # for importing the parent dirs
from collections import defaultdict
import numpy as np
from common.gridworld import GridWorld
from common.check import check_q  # [보충] 정답과 비교하는 도구
from common.utils import greedy_probs


class QLearningAgent:
    def __init__(self):
        self.gamma = 0.9
        self.alpha = 0.8
        self.epsilon = 0.1
        self.action_size = 4

        random_actions = {0: 0.25, 1: 0.25, 2: 0.25, 3: 0.25}
        self.pi = defaultdict(lambda: random_actions)
        self.b = defaultdict(lambda: random_actions)  # 행동 정책
        self.Q = defaultdict(lambda: 0)

    def get_action(self, state):
        action_probs = self.b[state]  # 행동 정책에서 가져옴
        actions = list(action_probs.keys())
        probs = list(action_probs.values())
        return np.random.choice(actions, p=probs)

    def update(self, state, action, reward, next_state, done):
        if done:  # 목표에 도달
            next_q_max = 0
        else:     # 그 외에는 다음 상태에서 Q 함수의 최댓값 계산
            next_qs = [self.Q[next_state, a] for a in range(self.action_size)]
            next_q_max = max(next_qs)

        # Q 함수 갱신
        target = reward + self.gamma * next_q_max
        self.Q[state, action] += (target - self.Q[state, action]) * self.alpha

        # 행동 정책과 대상 정책 갱신
        self.pi[state] = greedy_probs(self.Q, state, epsilon=0)
        self.b[state] = greedy_probs(self.Q, state, self.epsilon)


env = GridWorld()
agent = QLearningAgent()

episodes = 10000
for episode in range(episodes):
    state = env.reset()

    while True:
        action = agent.get_action(state)
        next_state, reward, done = env.step(action)

        agent.update(state, action, reward, next_state, done)
        if done:
            break
        state = next_state

# [보충] 정답과 비교. 이 환경에는 무작위성이 없어서 α가 0.8로 커도 정확히 수렴함
check_q(agent.Q, env, agent.gamma)

# [그림 6-15] Q 러닝으로 얻은 Q 함수와 정책
env.render_q(agent.Q)
