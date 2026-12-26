"""[보충] 4.5절 가치 반복법

정책 반복법은 평가가 수렴할 때까지 기다렸다가 개선합니다. 가치 반복법은 평가를 한 번만 하고 바로 개선합니다.
두 단계를 합치면 정책이 식에서 사라지고 최댓값만 남습니다(식 4.13). 이 생각이 6장의 Q 러닝으로 이어집니다.
    V(s) = max_a { r + γV(s') }

예측해 보기: 목표의 보상 +1은 한 번 갱신할 때마다 몇 칸씩 퍼질까요? 시작 칸 (2, 0)의 가치는 0.9의 몇 제곱일까요?
"""
if '__file__' in globals():
    import os, sys
    sys.path.append(os.path.join(os.path.dirname(__file__), '..'))
from collections import defaultdict
from common.gridworld import GridWorld
from ch04.policy_iter import greedy_policy


def value_iter_onestep(V, env, gamma):
    for state in env.states():       # 모든 상태에 차례로 접근
        if state == env.goal_state:  # 목표 상태에서의 가치 함수는 항상 0
            V[state] = 0
            continue

        action_values = []
        for action in env.actions():  # 모든 행동에 차례로 접근
            next_state = env.next_state(state, action)
            r = env.reward(state, action, next_state)
            value = r + gamma * V[next_state]  # 새로운 가치 함수
            action_values.append(value)

        V[state] = max(action_values)  # 최댓값 추출
    return V


def value_iter(V, env, gamma, threshold=0.001, is_render=True):
    while True:
        if is_render:
            env.render_v(V)

        old_V = V.copy()  # 갱신 전 가치 함수
        V = value_iter_onestep(V, env, gamma)

        # 갱신된 양의 최댓값 구하기
        delta = 0
        for state in V.keys():
            t = abs(V[state] - old_V[state])
            if delta < t:
                delta = t

        # 임계값과 비교
        if delta < threshold:
            break
    return V


# [그림 4-24] 및 [그림 4-25]
if __name__ == '__main__':
    V = defaultdict(lambda: 0)
    env = GridWorld()
    gamma = 0.9

    V = value_iter(V, env, gamma)  # 최적 가치 함수 찾기

    pi = greedy_policy(V, env, gamma)  # 최적 정책 찾기
    env.render_v(V, pi)

    # [보충] 결과 확인: 시작 칸에서 목표까지 5걸음이므로, 보상 1은 네 번 할인됨
    print(f'시작 칸의 가치: {V[env.start_state]:.4f}   0.9의 네제곱: {0.9 ** 4:.4f}')
    from ch04.policy_iter import policy_iter
    print('정책 반복법과 같은 정책인가?', pi == policy_iter(env, gamma, is_render=False))
