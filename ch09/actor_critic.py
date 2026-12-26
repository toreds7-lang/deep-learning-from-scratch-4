"""[보충] 9.4절 행위자-비평자

카트 폴의 보상은 늘 양수라서 REINFORCE는 별로인 행동의 확률도 올립니다.
'받은 점수' 대신 '예상보다 얼마나 좋았는지'(TD 오차 δ)를 가중치로 씁니다(식 9.6).
- 행위자(actor)  : 정책 신경망 pi. 행동을 고름
- 비평자(critic) : 가치 신경망 v. 행위자의 행동이 예상보다 좋았는지 평가함
에피소드가 끝나기를 기다리지 않고 한 걸음마다 배웁니다. 그 대신 가장 오래 걸립니다(5분쯤).

예측해 보기: 2000~3000 에피소드 구간의 총 보상은 REINFORCE보다 안정적일까요?
"""
if '__file__' in globals():
    import os, sys
    sys.path.append(os.path.join(os.path.dirname(__file__), '..'))
import numpy as np
np.int = int  # [변경] NumPy 1.24부터 없어진 이름. DeZero가 임포트될 때 필요함
import gymnasium as gym  # [변경] 책: import gym (Gym의 후속 패키지)
gym.logger.min_level = gym.logger.ERROR  # [보충] 'CartPole-v0은 옛 버전'이라는 경고를 숨김
from dezero import Model
from dezero import optimizers
import dezero.functions as F
import dezero.layers as L


class PolicyNet(Model):  # 정책 신경망
    def __init__(self, action_size=2):
        super().__init__()
        self.l1 = L.Linear(128)
        self.l2 = L.Linear(action_size)

    def forward(self, x):
        x = F.relu(self.l1(x))
        x = self.l2(x)
        x = F.softmax(x)  # 확률 출력
        return x


class ValueNet(Model):  # 가치 함수 신경망
    def __init__(self):
        super().__init__()
        self.l1 = L.Linear(128)
        self.l2 = L.Linear(1)

    def forward(self, x):
        x = F.relu(self.l1(x))
        x = self.l2(x)
        return x


class Agent:
    def __init__(self):
        self.gamma = 0.98
        self.lr_pi = 0.0002
        self.lr_v = 0.0005
        self.action_size = 2

        self.pi = PolicyNet()
        self.v = ValueNet()
        self.optimizer_pi = optimizers.Adam(self.lr_pi).setup(self.pi)
        self.optimizer_v = optimizers.Adam(self.lr_v).setup(self.v)

    def get_action(self, state):
        state = state[np.newaxis, :]  # 배치 처리용 축 추가
        probs = self.pi(state)
        probs = probs[0]
        action = np.random.choice(len(probs), p=probs.data)
        return action, probs[action]  # 선택된 행동과 해당 행동의 확률 반환

    def update(self, state, action_prob, reward, next_state, done):
        # 배치 처리용 축 추가
        state = state[np.newaxis, :]
        next_state = next_state[np.newaxis, :]

        # 가치 함수(self.v)의 손실 계산
        target = reward + self.gamma * self.v(next_state) * (1 - done)  # TD 목표
        target.unchain()
        v = self.v(state)  # 현재 상태의 가치 함수
        loss_v = F.mean_squared_error(v, target)  # 두 값의 평균 제곱 오차

        # 정책(self.pi)의 손실 계산
        delta = target - v
        delta.unchain()
        loss_pi = -F.log(action_prob) * delta

        # 신경망 학습
        self.v.cleargrads()
        self.pi.cleargrads()
        loss_v.backward()
        loss_pi.backward()
        self.optimizer_v.update()
        self.optimizer_pi.update()


episodes = 3000
env = gym.make('CartPole-v0', render_mode='rgb_array')
agent = Agent()
reward_history = []

for episode in range(episodes):
    state = env.reset()[0]
    done = False
    total_reward = 0

    while not done:
        action, prob = agent.get_action(state)
        next_state, reward, terminated, truncated, info = env.step(action)
        done = terminated | truncated

        agent.update(state, prob, reward, next_state, done)

        state = next_state
        total_reward += reward

    reward_history.append(total_reward)
    if episode % 100 == 0:
        print("episode :{}, total reward : {:.1f}".format(episode, total_reward))


# [보충] 에피소드 1000개마다의 평균
for start in range(0, episodes, 1000):
    print(f'에피소드 {start:4d}~{start + 999:4d}의 평균: {np.mean(reward_history[start:start + 1000]):.1f}')

# [그림 9-11]의 왼쪽 그래프
from common.utils import plot_total_reward
plot_total_reward(reward_history, window=100)  # [변경] 최근 100개의 평균도 함께 그림
