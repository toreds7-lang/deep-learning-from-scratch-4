"""[보충] 5~7장에서 학습한 결과를 정답과 비교하는 도구 (책에는 없는 파일)

그리드 월드는 작아서 4장의 동적 프로그래밍으로 정답을 정확히 계산할 수 있습니다.
5~7장의 에이전트는 환경의 규칙을 모른 채 배우므로, 이 정답과 비교하면 얼마나 잘 배웠는지 알 수 있습니다.
"""
from collections import defaultdict
from ch04.policy_eval import policy_eval
from ch04.value_iter import value_iter


def cells(env):  # 목표와 벽을 뺀 모든 칸
    return [s for s in env.states() if s not in (env.goal_state, env.wall_state)]


def check_v(V, env, gamma):
    """학습한 상태 가치 V를 무작위 정책의 정확한 가치와 비교"""
    pi = defaultdict(lambda: {0: 0.25, 1: 0.25, 2: 0.25, 3: 0.25})
    exact = policy_eval(pi, defaultdict(lambda: 0), env, gamma, threshold=1e-8)

    print('[정답과 비교]  칸    정답(4장)    학습 결과    차이')
    for s in cells(env):
        print(f'            {s}  {exact[s]:+8.3f}  {V[s]:+10.3f}  {V[s] - exact[s]:+9.3f}')
    print(f'가장 큰 차이: {max(abs(V[s] - exact[s]) for s in cells(env)):.3f}')


def check_q(Q, env, gamma):
    """학습한 행동 가치 Q를 최적 가치와 비교하고, 배운 정책을 따라가 봄"""
    best = value_iter(defaultdict(lambda: 0), env, gamma, threshold=1e-8, is_render=False)
    greedy = {s: max(env.actions(), key=lambda a: Q[s, a]) for s in cells(env)}

    print('[정답과 비교]  칸    최적 가치    학습한 최대 Q    고른 행동')
    for s in cells(env):
        # 고른 행동의 진짜 가치가 최적 가치보다 작으면 틀린 행동
        next_state = env.next_state(s, greedy[s])
        value = env.reward(s, greedy[s], next_state) + gamma * best[next_state]
        mark = '' if value > best[s] - 1e-6 else '  <- 최적이 아님'
        print(f'            {s}  {best[s]:8.3f}  {Q[s, greedy[s]]:12.3f}'
              f'          {env.action_meaning[greedy[s]]}{mark}')

    state, path = env.start_state, [env.start_state]
    while state != env.goal_state and len(path) <= 12:
        state = env.next_state(state, greedy[state])
        path.append(state)
    if state == env.goal_state:
        print(f'시작 칸에서 배운 정책을 따라가면 {len(path) - 1}걸음 만에 목표에 도착 (최단 5걸음)')
    else:
        print('시작 칸에서 배운 정책을 따라가면 목표에 도착하지 못함:', ' '.join(map(str, path[:7])), '...')
