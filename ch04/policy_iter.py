"""[보충] 4.4절 정책 반복법

평가: 지금 정책의 가치 함수를 구한다(policy_eval).
개선: 각 칸에서 '보상 + γ × 다음 칸의 가치'가 가장 큰 행동을 고른다(greedy_policy, 식 4.8).
둘을 정책이 더 이상 바뀌지 않을 때까지 되풀이합니다.

예측해 보기: 최적 정책에 닿을 때까지 평가를 몇 번이나 할까요? 그림이 평가 횟수만큼 나옵니다(창을 닫으면 다음 그림).
"""
if '__file__' in globals():
    import os, sys
    sys.path.append(os.path.join(os.path.dirname(__file__), '..'))
from collections import defaultdict
from common.gridworld import GridWorld
from ch04.policy_eval import policy_eval


def argmax(d):
    """d (dict)"""
    max_value = max(d.values())
    max_key = -1
    for key, value in d.items():
        if value == max_value:
            max_key = key
    return max_key


def greedy_policy(V, env, gamma):
    pi = {}

    for state in env.states():
        action_values = {}

        for action in env.actions():
            next_state = env.next_state(state, action)
            r = env.reward(state, action, next_state)
            value = r + gamma * V[next_state]
            action_values[action] = value

        max_action = argmax(action_values)
        action_probs = {0: 0, 1: 0, 2: 0, 3: 0}
        action_probs[max_action] = 1.0
        pi[state] = action_probs
    return pi


def policy_iter(env, gamma, threshold=0.001, is_render=True):
    pi = defaultdict(lambda: {0: 0.25, 1: 0.25, 2: 0.25, 3: 0.25})
    V = defaultdict(lambda: 0)

    while True:
        V = policy_eval(pi, V, env, gamma, threshold)  # 평가
        new_pi = greedy_policy(V, env, gamma)          # 개선

        if is_render:
            env.render_v(V, pi)

        if new_pi == pi:  # 갱신 여부 확인
            break
        pi = new_pi

    return pi


# 가치 함수와 정책 시각화(책의 [그림 4-16]은 처음과 마지막 그래프만 표시했음)
if __name__ == '__main__':
    env = GridWorld()
    gamma = 0.9
    pi = policy_iter(env, gamma)

    # [보충] 찾은 정책을 시작 칸부터 따라가기
    state, path = env.start_state, [env.start_state]
    while state != env.goal_state:
        state = env.next_state(state, argmax(pi[state]))
        path.append(state)
    print(' -> '.join(map(str, path)), f'({len(path) - 1}걸음)')
