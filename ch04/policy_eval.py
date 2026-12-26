"""[보충] 4.2.3절 반복적 정책 평가

두 칸짜리에서 한 일을 모든 칸으로 넓힙니다. 식은 그대로 식 4.3입니다.
    V(s) = Σ_a π(a|s) { r + γV(s') }
eval_onestep()이 모든 칸을 한 번 훑고, policy_eval()이 변화량이 threshold보다 작아질 때까지 되풀이합니다.

예측해 보기: 목표 바로 왼쪽 칸 (0, 2)의 가치는 양수일까요? 시작 칸 (2, 0)은 어떨까요?
"""
if '__file__' in globals():
    import os, sys
    sys.path.append(os.path.join(os.path.dirname(__file__), '..'))
from collections import defaultdict
from common.gridworld import GridWorld


def eval_onestep(pi, V, env, gamma=0.9):
    for state in env.states():  # ❶ 각 상태에 접근
        if state == env.goal_state:  # ❷ 목표 상태에서의 가치 함수는 항상 0
            V[state] = 0
            continue

        action_probs = pi[state]
        new_V = 0

        # 각 행동에 접근
        for action, action_prob in action_probs.items():
            next_state = env.next_state(state, action)
            r = env.reward(state, action, next_state)
            # 새로운 가치 함수
            new_V += action_prob * (r + gamma * V[next_state])

        V[state] = new_V
    return V


def policy_eval(pi, V, env, gamma, threshold=0.001):
    while True:
        old_V = V.copy()  # 갱신 전 가치 함수
        V = eval_onestep(pi, V, env, gamma)

        # 갱신된 양의 최댓값 계산
        delta = 0
        for state in V.keys():
            t = abs(V[state] - old_V[state])
            if delta < t:
                delta = t

        # 임계값과 비교
        if delta < threshold:
            break
    return V


if __name__ == '__main__':
    env = GridWorld()
    gamma = 0.9  # 할인율

    pi = defaultdict(lambda: {0: 0.25, 1: 0.25, 2: 0.25, 3: 0.25})  # 정책
    V = defaultdict(lambda: 0)  # 가치 함수

    V = policy_eval(pi, V, env, gamma)  # 정책 평가

    # [보충] 수렴한 V가 정말 벨만 방정식을 만족하는지 (0, 2) 칸에서 확인
    cell, total = (0, 2), 0
    for a, prob in pi[cell].items():
        s2 = env.next_state(cell, a)
        term = prob * (env.reward(cell, a, s2) + gamma * V[s2])
        total += term
        print(f'{env.action_meaning[a]:5s} -> {s2}: {prob} x ({env.reward(cell, a, s2):+.1f} + 0.9 x {V[s2]:+.3f}) = {term:+.4f}')
    print(f'네 값의 합 = {total:+.4f},  V[(0, 2)] = {V[cell]:+.4f}')

    # [그림 4-13] 무작위 정책의 가치 함수
    env.render_v(V, pi)
