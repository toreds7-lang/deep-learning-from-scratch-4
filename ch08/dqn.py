"""[보충] 8.2.4절 DQN (Deep Q Network)

7장의 신경망 Q 러닝에 두 가지 기술을 더합니다.
- 경험 재생    : 이어지는 데이터가 서로 비슷한 문제 → 버퍼에 모아 두고 무작위로 꺼내 배움(ReplayBuffer)
- 목표 신경망  : 정답이 자꾸 움직이는 문제 → 목표를 계산하는 신경망을 따로 두고 가끔씩만 맞춤(qnet_target)
학습에는 1분쯤 걸립니다. 결과는 실행할 때마다 크게 다르니(시드 다섯 개에서 마지막 플레이가 38~200점)
한 번의 결과로 판단하지 마세요.

예측해 보기: 총 보상은 어떤 모양으로 변할까요? 만점인 200에 한번 닿으면 계속 200을 유지할까요?
"""
if '__file__' in globals():  # [보충] 상위 폴더의 common을 쓰기 위함
    import os, sys
    sys.path.append(os.path.join(os.path.dirname(__file__), '..'))
import copy
from collections import deque
import random
import matplotlib.pyplot as plt
import numpy as np
np.int = int  # [변경] NumPy 1.24부터 없어진 이름. DeZero가 임포트될 때 필요함
import gymnasium as gym  # [변경] 책: import gym (Gym의 후속 패키지)
gym.logger.min_level = gym.logger.ERROR  # [보충] 'CartPole-v0은 옛 버전'이라는 경고를 숨김
from dezero import Model
from dezero import optimizers
import dezero.functions as F
import dezero.layers as L
from common.utils import moving_average  # [보충]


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


class QNet(Model):  # 신경망 클래스
    def __init__(self, action_size):
        super().__init__()
        self.l1 = L.Linear(128)
        self.l2 = L.Linear(128)
        self.l3 = L.Linear(action_size)

    def forward(self, x):
        x = F.relu(self.l1(x))
        x = F.relu(self.l2(x))
        x = self.l3(x)
        return x


class DQNAgent:  # 에이전트 클래스
    def __init__(self):
        self.gamma = 0.98
        self.lr = 0.0005
        self.epsilon = 0.1
        self.buffer_size = 10000  # 경험 재생 버퍼 크기
        self.batch_size = 32      # 미니배치 크기
        self.action_size = 2

        self.replay_buffer = ReplayBuffer(self.buffer_size, self.batch_size)
        self.qnet = QNet(self.action_size)         # 원본 신경망
        self.qnet_target = QNet(self.action_size)  # 목표 신경망
        self.optimizer = optimizers.Adam(self.lr)
        self.optimizer.setup(self.qnet)            # 옵티마이저에 qnet 등록

    def get_action(self, state):
        if np.random.rand() < self.epsilon:
            return np.random.choice(self.action_size)
        else:
            state = state[np.newaxis, :]  # 배치 처리용 차원 추가
            qs = self.qnet(state)
            return qs.data.argmax()

    def update(self, state, action, reward, next_state, done):
        # 경험 재생 버퍼에 경험 데이터 추가
        self.replay_buffer.add(state, action, reward, next_state, done)
        if len(self.replay_buffer) < self.batch_size:
            return  # 데이터가 미니배치 크기만큼 쌓이지 않았다면 여기서 끝

        # 미니배치 크기 이상이 쌓이면 미니배치 생성
        state, action, reward, next_state, done = self.replay_buffer.get_batch()
        qs = self.qnet(state)
        q = qs[np.arange(self.batch_size), action]

        next_qs = self.qnet_target(next_state)
        next_q = next_qs.max(axis=1)
        next_q.unchain()
        target = reward + (1 - done) * self.gamma * next_q

        loss = F.mean_squared_error(q, target)

        self.qnet.cleargrads()
        loss.backward()
        self.optimizer.update()

    def sync_qnet(self):  # 두 신경망 동기화
        self.qnet_target = copy.deepcopy(self.qnet)


if __name__ == '__main__':  # [변경] 10장에서 이 파일의 클래스를 가져다 쓸 수 있도록, 직접 실행할 때만 학습
    episodes = 300      # 에피소드 수
    sync_interval = 20  # 신경망 동기화 주기(20번째 에피소드마다 동기화)
    env = gym.make('CartPole-v0')
    agent = DQNAgent()
    reward_history = [] # 에피소드별 보상 기록

    for episode in range(episodes):
        state = env.reset()[0]
        done = False
        total_reward = 0

        while not done:
            action = agent.get_action(state)
            next_state, reward, terminated, truncated, info = env.step(action)
            done = terminated | truncated

            agent.update(state, action, reward, next_state, done)
            state = next_state
            total_reward += reward

        if episode % sync_interval == 0:
            agent.sync_qnet()

        reward_history.append(total_reward)
        if episode % 10 == 0:
            print("episode :{}, total reward : {}".format(episode, total_reward))


    # [보충] 에피소드 50개마다의 평균. 한번 잘하게 됐다고 계속 잘하지는 않음
    for start in range(0, episodes, 50):
        print(f'에피소드 {start:3d}~{start + 49:3d}의 평균: {np.mean(reward_history[start:start + 50]):.1f}')

    # [그림 8-8] 「카트 폴」에서 에피소드별 보상 총합의 추이
    plt.xlabel('Episode')
    plt.ylabel('Total Reward')
    plt.plot(range(len(reward_history)), reward_history)
    plt.plot(range(19, len(reward_history)), moving_average(reward_history, 20), lw=2)  # [보충] 최근 20개의 평균
    plt.show()


    # 학습이 끝난 에이전트에 탐욕 행동을 선택하도록 하여 플레이
    agent.epsilon = 0  # 탐욕 정책(무작위로 행동할 확률 ε을 0로 설정)
    env = gym.make('CartPole-v0', render_mode='human')  # [변경] 플레이하는 모습을 화면으로 봄
    state = env.reset()[0]
    done = False
    total_reward = 0

    while not done:
        action = agent.get_action(state)
        next_state, reward, terminated, truncated, info = env.step(action)
        done = terminated | truncated
        state = next_state
        total_reward += reward
        env.render()
    print('Total Reward:', total_reward)
    env.close()

    # [보충] 한 번은 운일 수 있으니 화면 없이 20번 더 플레이(랜덤 에이전트는 평균 23걸음쯤)
    env = gym.make('CartPole-v0')
    scores = []
    for _ in range(20):
        state, done, score = env.reset()[0], False, 0
        while not done:
            state, reward, terminated, truncated, info = env.step(agent.get_action(state))
            done = terminated | truncated
            score += reward
        scores.append(int(score))
    print('탐색 없이 20번:', scores, ' 평균:', np.mean(scores))
