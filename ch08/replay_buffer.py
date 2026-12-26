"""[보충] 8.2.2절 경험 재생

연달아 얻은 경험은 서로 비슷합니다. 비슷한 데이터만 이어서 배우면 학습이 한쪽으로 치우칩니다.
그래서 경험을 버퍼에 모아 두고, 그중에서 무작위로 여러 개(미니배치)를 꺼내 배웁니다.
하나의 경험을 여러 번 쓸 수 있다는 장점도 있습니다.

예측해 보기: 미니배치 크기가 32이고 상태의 원소가 4개일 때, 출력될 다섯 배열의 형상을 차례로 적어 보세요.
"""
from collections import deque
import random
import numpy as np
import gymnasium as gym  # [변경] 책: import gym (Gym의 후속 패키지)
gym.logger.min_level = gym.logger.ERROR  # [보충] 'CartPole-v0은 옛 버전'이라는 경고를 숨김


class ReplayBuffer:
    def __init__(self, buffer_size, batch_size):
        self.buffer = deque(maxlen=buffer_size)
        self.batch_size = batch_size

    def add(self, state, action, reward, next_state, done):
        data = (state, action, reward, next_state, done)
        self.buffer.append(data)

    def __len__(self):
        return len(self.buffer)

    def get_batch(self):
        data = random.sample(self.buffer, self.batch_size)

        state = np.stack([x[0] for x in data])
        action = np.array([x[1] for x in data])
        reward = np.array([x[2] for x in data])
        next_state = np.stack([x[3] for x in data])
        done = np.array([x[4] for x in data]).astype(np.int32)
        return state, action, reward, next_state, done


env = gym.make('CartPole-v0', render_mode='human')
replay_buffer = ReplayBuffer(buffer_size=10000, batch_size=32)

for episode in range(10):  # 에피소드 10회 수행
    state = env.reset()[0]
    done = False

    while not done:
        action = 0  # 항상 0번째 행동만 수행
        next_state, reward, terminated, truncated, info = env.step(action) # 경험 데이터 획득
        done = terminated | truncated

        replay_buffer.add(state, action, reward, next_state, done)   # 버퍼에 추가
        state = next_state

# 경험 데이터 버퍼로부터 미니배치 생성
state, action, reward, next_state, done = replay_buffer.get_batch()
print(state.shape)       # (32, 4)
print(action.shape)      # (32,)
print(reward.shape)      # (32,)
print(next_state.shape)  # (32, 4)
print(done.shape)        # (32,)


# [보충] 이어지는 경험과 무작위로 뽑은 경험의 비교(막대의 각도)
in_a_row = [replay_buffer.buffer[i][0][2] for i in range(8)]
print('이어지는 경험 8개  :', ' '.join(f'{angle:+.2f}' for angle in in_a_row))
print('미니배치에서 뽑은 8개:', ' '.join(f'{angle:+.2f}' for angle in state[:8, 2]))
