"""[보충] 9.2절 REINFORCE

어떤 행동이 좋았는지는 그 행동을 한 뒤에 받은 보상으로만 따져야 합니다. 이미 지나간 보상은 그 행동과 상관이 없습니다.
그래서 가중치를 에피소드 전체의 수익 G(τ)에서 시간 t 이후의 수익 G_t로 바꿉니다(식 9.3).
simple_pg.py와 다른 곳은 update()뿐입니다. 두 개이던 반복문이 하나로 합쳐집니다.
학습에는 3분쯤 걸립니다(simple_pg.py보다 오래 버티게 되어 걸음 수가 많아집니다).

예측해 보기: 바꾼 것은 가중치뿐입니다. 같은 3000 에피소드에서 simple_pg.py보다 높은 보상에 닿을까요?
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


class Policy(Model):
    def __init__(self, action_size):
        super().__init__()
        self.l1 = L.Linear(128)
        self.l2 = L.Linear(action_size)

    def forward(self, x):
        x = F.relu(self.l1(x))
        x = F.softmax(self.l2(x))
        return x


class Agent:
    def __init__(self):
        self.gamma = 0.98
        self.lr = 0.0002
        self.action_size = 2

        self.memory = []
        self.pi = Policy(self.action_size)
        self.optimizer = optimizers.Adam(self.lr)
        self.optimizer.setup(self.pi)

    def get_action(self, state):
        state = state[np.newaxis, :]
        probs = self.pi(state)
        probs = probs[0]
        action = np.random.choice(len(probs), p=probs.data)
        return action, probs[action]

    def add(self, reward, prob):
        data = (reward, prob)
        self.memory.append(data)

    def update(self):
        self.pi.cleargrads()

        G, loss = 0, 0
        for reward, prob in reversed(self.memory):
            G = reward + self.gamma * G  # 수익 G 계산
            loss += -F.log(prob) * G     # 손실 함수 계산

        loss.backward()
        self.optimizer.update()
        self.memory = []


episodes = 3000
env = gym.make('CartPole-v0', render_mode='rgb_array')
agent = Agent()
reward_history = []

for episode in range(episodes):
    state = env.reset()[0]
    done = False
    sum_reward = 0

    while not done:
        action, prob = agent.get_action(state)
        next_state, reward, terminated, truncated, info = env.step(action)
        done = terminated | truncated

        agent.add(reward, prob)
        state = next_state
        sum_reward += reward

    agent.update()

    reward_history.append(sum_reward)
    if episode % 100 == 0:
        print("episode :{}, total reward : {:.1f}".format(episode, sum_reward))


# [보충] 에피소드 1000개마다의 평균
for start in range(0, episodes, 1000):
    print(f'에피소드 {start:4d}~{start + 999:4d}의 평균: {np.mean(reward_history[start:start + 1000]):.1f}')

# [그림 9-4]의 왼쪽 그래프
from common.utils import plot_total_reward
plot_total_reward(reward_history, window=100)  # [변경] 최근 100개의 평균도 함께 그림
