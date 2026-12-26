"""[보충] 4.2.1절 그리드 월드 환경 살펴보기

3x4 그리드 월드의 모양과 규칙을 확인합니다. 그림의 숫자는 난수라서 뜻이 없고, 색과 숫자의 관계만 보면 됩니다.
초록색이 진할수록 값이 크고, 빨간색이 진할수록 값이 작습니다(음수).
"""
if '__file__' in globals():
    import os, sys
    sys.path.append(os.path.join(os.path.dirname(__file__), '..'))
import numpy as np
from common.gridworld import GridWorld

env = GridWorld()
V = {}
for state in env.states():
    V[state] = np.random.randn()  # 더미 상태 가치 함수
# [보충] 움직이지 않고 환경의 규칙을 물어보기. 이렇게 물어볼 수 있다는 것이 4장(동적 프로그래밍)의 전제 조건
for state, action in [((2, 0), 0), ((2, 0), 2), ((1, 0), 3), ((0, 2), 3), ((1, 2), 3)]:
    next_state = env.next_state(state, action)
    print(f'{state}에서 {env.action_meaning[action]:5s} -> {next_state}, 보상 {env.reward(state, action, next_state)}')
# 테두리 밖이나 벽으로 가려고 하면 제자리에 남음

env.render_v(V)
