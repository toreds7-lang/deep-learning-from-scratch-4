"""10.5.2절 MDP로 공식화하기 위한 팁: 보상을 잘못 정하면 생기는 일

칸 7개가 한 줄로 놓여 있습니다. 배달 로봇이 0번 칸에서 출발해 6번 칸(목표)에 가면 됩니다.
보상을 세 가지로 정해 6장의 Q 러닝(ch06/q_learning_simple.py)으로 배워 봅니다. 알고리즘은 모두 같고 보상만 다릅니다.
- 목표만       : 목표에 닿으면 +10
- 중간 칭찬 +1 : 위와 같고, 중간의 3번 칸에 들어갈 때마다 +1
- 퍼텐셜       : 목표만 + (γΦ(s') - Φ(s)). Φ는 목표에 가까울수록 큰 값. 다가가면 칭찬하고 멀어지면 도로 뺌

예측해 보기: '중간 칭찬 +1'로 배운 로봇은 어떻게 움직일까요?
"""
if '__file__' in globals():
    import os, sys
    sys.path.append(os.path.join(os.path.dirname(__file__), '..'))
import numpy as np
from common.utils import set_seed

GOAL, CHECKPOINT, CELLS, GAMMA = 6, 3, 7, 0.95


def potential(s):  # 목표에 가까울수록 큰 값
    return s - GOAL


REWARDS = {  # ★ 보상 설계 세 가지: (지금 칸, 다음 칸) → 보상
    '목표만': lambda s, s2: 10.0 * (s2 == GOAL),
    '중간 칭찬 +1': lambda s, s2: 10.0 * (s2 == GOAL) + 1.0 * (s2 == CHECKPOINT),
    '퍼텐셜': lambda s, s2: 10.0 * (s2 == GOAL) + GAMMA * potential(s2) - potential(s),
}


def move(s, action):  # 행동 0 = 왼쪽, 1 = 오른쪽. 끝에서 더 가면 제자리
    return min(max(s + (1 if action == 1 else -1), 0), GOAL)


def greedy(Q, s):  # Q 값이 같으면 무작위로 고름
    return np.random.choice(np.flatnonzero(Q[s] == Q[s].max()))


def q_learning(reward_fn, episodes=2000, alpha=0.1, epsilon=0.2):  # [6장] Q 러닝
    Q = np.zeros((CELLS, 2))
    for _ in range(episodes):
        s = 0
        for _ in range(100):
            a = np.random.randint(2) if np.random.rand() < epsilon else greedy(Q, s)
            s2 = move(s, a)
            target = reward_fn(s, s2) + (0 if s2 == GOAL else GAMMA * Q[s2].max())
            Q[s, a] += alpha * (target - Q[s, a])
            s = s2
            if s == GOAL:
                break
    return Q


if __name__ == '__main__':
    set_seed()
    for name, reward_fn in REWARDS.items():
        Q = q_learning(reward_fn)
        s, path, score = 0, [0], 0.0
        while s != GOAL and len(path) <= 50:  # 학습한 정책대로 최대 50걸음
            s2 = move(s, greedy(Q, s))
            score += reward_fn(s, s2)
            s = s2
            path.append(s)
        shown = ' '.join(map(str, path[:14])) + (' ...' if len(path) > 14 else '')
        print(f'[{name}] 목표 도착: {"예" if s == GOAL else "아니요"}, 걸음: {len(path) - 1}, 보상 합계: {score:.1f}')
        print(f'    지나간 칸: {shown}')

    # 결과 읽는 법
    # - 중간 칭찬 +1: 목표에 가지 않고 3번 칸을 들락날락함. 곧장 갈 때의 11점보다 보상이 많기 때문.
    #   로봇은 틀리지 않았음. 시킨 대로 보상을 최대로 만들었을 뿐. 이런 일을 '보상 해킹'이라고 함
    # - 퍼텐셜: 제자리를 맴돌아서는 이득을 볼 수 없음. 이렇게 더한 보상은 가장 좋은 정책을 바꾸지 않는다는 것이 증명되어 있음
    # - 보상 합계만 보면 '중간 칭찬 +1'이 가장 잘 배운 것처럼 보임. 점수만 보지 말고 실제로 무엇을 하는지 꼭 확인할 것
