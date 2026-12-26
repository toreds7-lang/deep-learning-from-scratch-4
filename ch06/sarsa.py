"""[보충] 6.2절 SARSA (온-정책 TD 제어)

TD법의 V를 Q로 바꾸면 SARSA입니다(식 6.10). 갱신에 (S, A, R, S', A')를 쓰므로 이런 이름이 붙었습니다.
    Q(S, A) += α { R + γQ(S', A') - Q(S, A) }
다음 행동 A'까지 알아야 하므로, 한 걸음 늦게 갱신합니다. 그래서 memory에 두 걸음을 담아 둡니다.

예측해 보기: 폭탄 왼쪽 칸 (1, 2)의 네 가지 Q 값 중 가장 작은 것은 어느 방향일까요?
"""
import os, sys; sys.path.append(os.path.join(os.path.dirname(__file__), '..'))  # for importing the parent dirs
from collections import defaultdict, deque
import numpy as np
from common.gridworld import GridWorld
from common.check import check_q  # [보충] 정답과 비교하는 도구
from common.utils import greedy_probs


class SarsaAgent:
    def __init__(self):
        self.gamma = 0.9
        self.alpha = 0.1  # [변경] 책: 0.8. 탐색 행동이 섞이면 목표가 흔들리므로 조금씩 고침
        self.epsilon = 0.1
        self.action_size = 4

        random_actions = {0: 0.25, 1: 0.25, 2: 0.25, 3: 0.25}
        self.pi = defaultdict(lambda: random_actions)
        self.Q = defaultdict(lambda: 0)
        self.memory = deque(maxlen=2)  # deque 사용

    def get_action(self, state):
        action_probs = self.pi[state]  # pi에서 선택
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
        next_q = 0 if done else self.Q[next_state, next_action]  # 다음 Q 함수

        # TD법으로 self.Q 갱신
        target = reward + self.gamma * next_q
        self.Q[state, action] += (target - self.Q[state, action]) * self.alpha
        
        # 정책 개선
        self.pi[state] = greedy_probs(self.Q, state, self.epsilon)


env = GridWorld()
agent = SarsaAgent()

episodes = 10000
for episode in range(episodes):
    state = env.reset()
    agent.reset()

    while True:
        action = agent.get_action(state)
        next_state, reward, done = env.step(action)

        agent.update(state, action, reward, done)  # 매번 호출

        if done:
            # 목표에 도달했을 때도 호출
            agent.update(next_state, None, None, None)
            break
        state = next_state

# [보충] 정답과 비교. 온-정책이라 탐색하다 돌아가는 손해까지 가치에 들어가므로 정답보다 조금 작음
# 20번 실행했을 때 시작 칸의 최대 Q는 0.59~0.64이고 언제나 목표에 도착함
# 책의 α = 0.8에서는 최근 한두 번의 경험이 값을 거의 결정함. 0.41~0.66으로 출렁이고 한 번은 목표에 가지 못했음
check_q(agent.Q, env, agent.gamma)

# [그림 6-7] SARSA로 얻은 결과
env.render_q(agent.Q)
