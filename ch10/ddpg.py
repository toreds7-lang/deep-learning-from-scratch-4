"""10.2.2절 DDPG: 행동이 연속일 때

DQN은 max_a Q(s, a)를 구하려고 모든 행동의 Q 값을 비교합니다. '모터를 1.37만큼 돌리기'처럼 행동이 연속된 숫자이면
후보가 끝없이 많아 비교할 수 없습니다. 그래서 가장 좋은 행동을 바로 내놓는 신경망 μ(s)를 따로 배웁니다.
      max_a Q(s, a)  ≈  Q(s, μ(s))

8장의 DQN(ch08/dqn.py)에서 바뀌는 것
- 목표의 max        → Q(S', μ(S'))
- 목표 신경망       → 가끔 통째로 복사하지 않고, 매번 조금씩 따라감(soft_update)
- ε-탐욕 탐색       → 행동에 잡음 더하기
- 행위자의 손실 추가 → -Q(s, μ(s)). 비평자가 '행동을 어느 쪽으로 바꾸면 Q가 커지는지' 알려 줌

문제는 진자 세우기(Pendulum)입니다. 힘이 약해서 좌우로 흔들어 힘을 모아야 합니다.
상태는 (cos θ, sin θ, 각속도), 행동은 -2~2의 토크이고, 보상은 언제나 0 이하라서 총 보상이 0에 가까울수록 좋습니다.

학습에는 1분쯤 걸립니다.

예측해 보기: 아무렇게나 돌리면 -1250점쯤입니다. 몇 에피소드쯤에서 이 점수를 벗어날까요?
"""
if '__file__' in globals():
    import os, sys
    sys.path.append(os.path.join(os.path.dirname(__file__), '..'))
import copy
import numpy as np
np.int = int  # NumPy 1.24부터 없어진 이름. DeZero가 임포트될 때 필요함
import matplotlib.pyplot as plt
import gymnasium as gym
gym.logger.min_level = gym.logger.ERROR  # 'CartPole-v0은 옛 버전'이라는 경고를 숨김
import dezero
from dezero import Model
from dezero import optimizers
import dezero.functions as F
import dezero.layers as L
from common.utils import set_seed
from ch08.dqn import ReplayBuffer  # [8장] 경험 재생 버퍼를 그대로 사용


class Actor(Model):  # 행위자 μ(s): 상태(3) → 토크 하나
    def __init__(self, action_max=2.0):
        super().__init__()
        self.action_max = action_max
        self.l1 = L.Linear(128)
        self.l2 = L.Linear(128)
        self.l3 = L.Linear(1)

    def forward(self, s):
        x = F.relu(self.l1(s))
        x = F.relu(self.l2(x))
        return F.tanh(self.l3(x)) * self.action_max  # tanh로 -1~1, 거기에 2를 곱해 -2~2


class Critic(Model):  # 비평자 Q(s, a): 상태와 행동을 함께 입력받아 숫자 하나를 출력
    def __init__(self):
        super().__init__()
        self.l_s = L.Linear(128)
        self.l_a = L.Linear(128, nobias=True)
        self.l2 = L.Linear(128)
        self.l3 = L.Linear(1)

    def forward(self, s, a):
        x = F.relu(self.l_s(s) + self.l_a(a))  # s와 a를 이어 붙여 한 층에 넣는 것과 같은 계산
        x = F.relu(self.l2(x))
        return self.l3(x)


class DDPGAgent:
    def __init__(self):
        self.gamma = 0.98
        self.kappa = 0.01  # 목표 신경망이 한 번에 따라가는 비율 κ
        self.noise = 0.2   # 탐색용 잡음의 크기(행동의 최댓값 2에 대한 비율)
        self.replay_buffer = ReplayBuffer(buffer_size=50000, batch_size=64)

        self.actor, self.critic = Actor(), Critic()
        s, a = np.zeros((1, 3), dtype=np.float32), np.zeros((1, 1), dtype=np.float32)
        self.actor(s), self.critic(s, a)  # DeZero는 첫 순전파 때 가중치를 만들므로, 복사하기 전에 한 번 실행
        self.actor_target = copy.deepcopy(self.actor)
        self.critic_target = copy.deepcopy(self.critic)
        self.optimizer_actor = optimizers.Adam(0.0005).setup(self.actor)
        self.optimizer_critic = optimizers.Adam(0.001).setup(self.critic)

    def get_action(self, state, explore=True):
        with dezero.no_grad():
            action = self.actor(state[np.newaxis, :]).data[0]
        if explore:  # ε-탐욕 대신 행동에 잡음을 더해 탐색
            action = action + np.random.normal(0, self.noise * 2, size=1)
        return np.clip(action, -2, 2).astype(np.float32)

    def update(self, state, action, reward, next_state, done):
        self.replay_buffer.add(state, action, reward, next_state, done)
        if len(self.replay_buffer) < 1000:
            return
        state, action, reward, next_state, done = self.replay_buffer.get_batch()
        reward = reward.reshape(-1, 1).astype(np.float32)
        done = done.reshape(-1, 1)

        # (1) 비평자: [8장] DQN과 같은 방법. ★ max 자리에 목표 행위자의 행동을 넣음
        with dezero.no_grad():
            next_q = self.critic_target(next_state, self.actor_target(next_state))
        target = reward + (1 - done) * self.gamma * next_q.data
        loss_critic = F.mean_squared_error(self.critic(state, action), target.astype(np.float32))
        self.critic.cleargrads()
        loss_critic.backward()
        self.optimizer_critic.update()

        # ★ (2) 행위자: Q(s, μ(s))가 커지도록 μ를 고침
        loss_actor = -F.sum(self.critic(state, self.actor(state))) / len(state)
        self.actor.cleargrads()
        loss_actor.backward()
        self.optimizer_actor.update()  # 행위자의 매개변수만 고침

        # (3) 목표 신경망을 조금씩 따라가게 함
        self.soft_update(self.actor, self.actor_target)
        self.soft_update(self.critic, self.critic_target)

    def soft_update(self, net, target_net):
        params, target_params = {}, {}
        net._flatten_params(params)  # 이름 → 매개변수
        target_net._flatten_params(target_params)
        for name, param in params.items():  # 1장의 지수 이동 평균과 같은 식
            target_params[name].data += self.kappa * (param.data - target_params[name].data)


def play(agent, episodes, render_mode=None, seed=100):  # 잡음 없이 플레이
    env = gym.make('Pendulum-v1', render_mode=render_mode)
    env.reset(seed=seed)
    scores = []
    for _ in range(episodes):
        state, done, score = env.reset()[0], False, 0
        while not done:
            state, reward, terminated, truncated, _ = env.step(agent.get_action(state, explore=False))
            done = terminated | truncated
            score += reward
        scores.append(score)
    env.close()
    return scores


if __name__ == '__main__':
    episodes = 60
    env = gym.make('Pendulum-v1')
    set_seed()
    env.reset(seed=0)
    agent = DDPGAgent()
    reward_history = []

    for episode in range(episodes):
        state = env.reset()[0]
        done = False
        total_reward = 0

        while not done:
            action = agent.get_action(state)
            next_state, reward, terminated, truncated, info = env.step(action)
            done = terminated | truncated

            # done이 아니라 terminated를 저장: 진자는 200걸음이 되면 시간이 다 되어 멈출 뿐, 그 상태가 '끝'은 아님
            agent.update(state, action, reward, next_state, terminated)
            state = next_state
            total_reward += reward

        reward_history.append(total_reward)
        if episode % 10 == 0:
            print("episode :{}, total reward : {:.1f}".format(episode, total_reward))

    scores = play(agent, episodes=20)
    print(f'잡음 없이 20번: 평균 {np.mean(scores):.0f}, 가장 나쁜 판 {min(scores):.0f}  (무작위 행동은 평균 -1250쯤)')

    # 비평자의 값 확인: 보상이 언제나 0 이하이므로 진짜 Q도 0을 넘을 수 없음
    upright = np.array([1.0, 0.0, 0.0], dtype=np.float32)  # 똑바로 서서 멈춘 상태
    q = agent.critic(upright[np.newaxis, :], agent.get_action(upright, explore=False)[np.newaxis, :])
    print(f'똑바로 선 상태의 Q: {float(q.data[0, 0]):+.1f}  (0보다 크면 과대평가)')

    plt.plot(reward_history, label='DDPG')
    plt.axhline(-1250, color='#444444', lw=1, ls='--', label='random agent')
    plt.xlabel('Episode')
    plt.ylabel('Total Reward')
    plt.legend()
    plt.show()

    # 배운 정책의 지도: 각도와 각속도마다 어떤 토크를 내는가
    degrees, speeds = np.linspace(-180, 180, 121), np.linspace(-8, 8, 81)
    states = np.array([[np.cos(t), np.sin(t), v] for v in speeds for t in np.radians(degrees)], dtype=np.float32)
    torque = agent.actor(states).data.reshape(len(speeds), len(degrees))
    plt.imshow(torque, origin='lower', extent=[-180, 180, -8, 8], aspect='auto', cmap='coolwarm', vmin=-2, vmax=2)
    plt.colorbar(label='torque')
    plt.xlabel('angle (deg, 0 = upright)')
    plt.ylabel('angular velocity')
    plt.show()

    play(agent, episodes=2, render_mode='human')  # 배운 정책이 움직이는 모습을 화면으로 봄

    # 결과 읽는 법
    # - 23~39 에피소드 무렵에 크게 좋아짐(시드 다섯 개로 확인)
    # - 지도의 가운데(똑바로 선 자세): 기운 쪽의 반대로 밀어 균형을 잡음
    # - 지도의 양 끝(매달린 자세): 움직이던 방향으로 더 밀어 그네처럼 힘을 모음. 아무도 가르쳐 주지 않은 전략
    # - Q 값이 과대평가되어도 행동 사이의 순서가 맞으면 정책은 잘 작동함. 과대평가를 줄인 후속 알고리즘이 TD3
