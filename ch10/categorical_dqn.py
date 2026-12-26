"""10.3.1절 범주형 DQN (C51): 평균 대신 분포를 배우기

Q 값은 수익의 평균입니다. 평균이 25라고 해도 언제나 25인 것과, 반은 0이고 반은 50인 것은 전혀 다릅니다.
범주형 DQN은 수익의 분포를 배웁니다. 수익의 범위를 51개의 눈금 z로 나누고, 눈금마다 확률 p를 출력합니다.
      Q(s, a) = Σ z_i × p_i(s, a)

8장의 DQN(ch08/dqn.py)에서 바뀌는 것
- 신경망의 출력: 행동마다 숫자 1개 → 확률 51개 (DistNet)
- 목표        : 숫자 → 분포. 다음 상태의 분포를 γ배로 좁히고 보상만큼 옮긴 뒤, 어긋난 눈금을 맞춤 (project)
- 손실        : 제곱 오차 → 교차 엔트로피 (수익이 51개 칸 중 어디에 떨어질지 맞히는 분류 문제)

두 알고리즘을 차례로 학습하므로 1분 30초쯤 걸립니다.

예측해 보기: DQN과 비교해 배우는 속도와 마지막 실력 중 무엇이 달라질까요?
"""
if '__file__' in globals():
    import os, sys
    sys.path.append(os.path.join(os.path.dirname(__file__), '..'))
import time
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
from common.utils import moving_average, set_seed
from ch08.dqn import DQNAgent  # [8장] 버퍼, ε-탐욕, 동기화는 그대로 물려받음


class DistNet(Model):  # 행동마다 숫자 하나가 아니라 확률 51개를 출력
    def __init__(self, action_size, num_atoms):
        super().__init__()
        self.shape = (-1, action_size, num_atoms)
        self.l1 = L.Linear(128)
        self.l2 = L.Linear(128)
        self.l3 = L.Linear(action_size * num_atoms)

    def forward(self, x):
        x = F.relu(self.l1(x))
        x = F.relu(self.l2(x))
        x = self.l3(x).reshape(self.shape)  # (배치, 행동 2, 눈금 51)
        return F.log_softmax(x, axis=2)     # 눈금 방향으로 합이 1인 확률의 로그


def project(z, reward, done, gamma, next_probs):  # ★ 옮겨진 분포를 원래 눈금 위로 되돌림
    n, num_atoms = next_probs.shape
    dz = z[1] - z[0]
    z_hat = reward[:, None] + (1 - done[:, None]) * gamma * z  # 눈금을 R + γz로 옮김
    b = (np.clip(z_hat, z[0], z[-1]) - z[0]) / dz              # 몇 번째 눈금 자리인가(소수)
    l = np.floor(b).astype(int)
    u = np.minimum(l + 1, num_atoms - 1)

    # np.bincount: 같은 눈금에 떨어진 확률을 모두 더함
    first = np.arange(n)[:, None] * num_atoms  # 배치의 각 행이 시작하는 자리
    to_left = next_probs * (l + 1 - b)  # 왼쪽 눈금에 가까운 만큼
    to_right = next_probs * (b - l)     # 오른쪽 눈금에 가까운 만큼
    m = np.bincount((first + l).ravel(), to_left.ravel(), n * num_atoms)
    m += np.bincount((first + u).ravel(), to_right.ravel(), n * num_atoms)
    return m.reshape(n, num_atoms).astype(np.float32)


class CategoricalDQNAgent(DQNAgent):
    def __init__(self, num_atoms=51, v_min=0.0, v_max=50.0):  # 카트 폴의 수익은 최대 49쯤(0.98로 할인)
        super().__init__()
        self.z = np.linspace(v_min, v_max, num_atoms).astype(np.float32)  # 수익의 눈금
        self.qnet = DistNet(self.action_size, num_atoms)
        self.qnet_target = DistNet(self.action_size, num_atoms)
        self.optimizer = optimizers.Adam(0.00025).setup(self.qnet)  # DQN의 절반(이유는 아래 '결과 읽는 법')

    def get_action(self, state):
        if np.random.rand() < self.epsilon:
            return np.random.choice(self.action_size)
        with dezero.no_grad():
            probs = np.exp(self.qnet(state[np.newaxis, :]).data)
        return (probs * self.z).sum(axis=2).argmax()  # ★ 분포의 평균이 Q 값

    def update(self, state, action, reward, next_state, done):
        self.replay_buffer.add(state, action, reward, next_state, done)
        if len(self.replay_buffer) < self.batch_size:
            return
        state, action, reward, next_state, done = self.replay_buffer.get_batch()
        rows = np.arange(self.batch_size)

        with dezero.no_grad():  # 목표 분포: 다음 상태에서 평균이 가장 큰 행동의 분포를 옮긴 것
            next_probs = np.exp(self.qnet_target(next_state).data)
        next_action = (next_probs * self.z).sum(axis=2).argmax(axis=1)
        m = project(self.z, reward, done, self.gamma, next_probs[rows, next_action])

        log_p = self.qnet(state)[rows, action]      # 실제로 한 행동의 분포
        loss = -F.sum(log_p * m) / self.batch_size  # ★ 제곱 오차 대신 교차 엔트로피

        self.qnet.cleargrads()
        loss.backward()
        self.optimizer.update()


def train_dqn(agent, episodes=300, sync_interval=20, seed=0):  # [8장] 학습 반복문을 함수로 묶음
    env = gym.make('CartPole-v0')
    env.reset(seed=seed)
    reward_history, start = [], time.time()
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
        if (episode + 1) % 50 == 0:
            print(f'  에피소드 {episode - 49:3d}~{episode:3d} ({time.time() - start:3.0f}초): 평균 {np.mean(reward_history[-50:]):.1f}')
    return reward_history


def greedy_scores(agent, episodes=20, seed=1000):  # 탐색을 끄고 실력을 잼
    epsilon, agent.epsilon = agent.epsilon, 0
    env = gym.make('CartPole-v0')
    env.reset(seed=seed)
    scores = []
    for _ in range(episodes):
        state, done, score = env.reset()[0], False, 0
        while not done:
            state, reward, terminated, truncated, _ = env.step(agent.get_action(state))
            done = terminated | truncated
            score += reward
        scores.append(score)
    agent.epsilon = epsilon
    return scores


if __name__ == '__main__':
    # project()를 눈금 5개짜리 작은 예로 확인: 수익이 확실히 5인 분포를 1 + 0.9 × 5 = 5.5로 옮김
    z = np.array([-10.0, -5.0, 0.0, 5.0, 10.0])
    before = np.array([[0.0, 0.0, 0.0, 1.0, 0.0]])
    after = project(z, reward=np.array([1.0]), done=np.array([0]), gamma=0.9, next_probs=before)
    print('눈금   :', z)
    print('옮기기 전:', before[0], ' 평균 =', (before[0] * z).sum())
    print('옮긴 뒤 :', after[0].round(2), ' 평균 =', (after[0] * z).sum().round(2))  # 5.5라는 눈금은 없으므로 5와 10에 나눔

    agents = {'DQN': DQNAgent, 'Categorical DQN': CategoricalDQNAgent}
    for name, agent_class in agents.items():
        print(name)
        set_seed()
        agent = agent_class()
        history = train_dqn(agent)
        scores = greedy_scores(agent)
        print(f'  탐색 없이 20번: 평균 {np.mean(scores):.1f}, 가장 나쁜 판 {min(scores):.0f}')
        plt.plot(range(19, len(history)), moving_average(history, 20), label=name)
    plt.xlabel('Episode')
    plt.ylabel('Total Reward (average of last 20)')
    plt.legend()
    plt.show()

    # 배운 분포 들여다보기(마지막에 학습한 agent가 범주형 DQN)
    cases = {'upright, standing still': [0, 0, 0, 0],
             'tilted 6 deg, falling': [0, 0, 0.105, 1.0],
             'tilted 11 deg, falling fast': [0, 0, 0.192, 2.0]}
    fig, axes = plt.subplots(1, 3, figsize=(12, 3), sharex=True)
    for ax, (title, state) in zip(axes, cases.items()):
        probs = np.exp(agent.qnet(np.array([state], dtype=np.float32)).data[0])
        q = (probs * agent.z).sum(axis=1)
        best = q.argmax()
        ax.bar(agent.z, probs[best], width=0.9)
        ax.axvline(q[best], color='#222222', ls='--', lw=1, label=f'mean (Q) = {q[best]:.1f}')
        ax.set_title(title, fontsize=10)
        ax.set_xlabel('return')
        ax.legend(fontsize=8)
    axes[0].set_ylabel('probability')
    plt.show()

    # 결과 읽는 법 (시드 다섯 개로 확인)
    # - 범주형 DQN이 가장 먼저 좋아짐
    # - 하지만 학습률에 민감함. 8장의 학습률(0.0005) 그대로 쓰면 빨리 배우고도 뒤에 무너져 DQN보다 못함
    # - 학습률을 절반(0.00025)으로 낮추면 DQN도 똑같이 좋아져 마지막 실력은 비슷함(178.5와 177.2)
    #   → 알고리즘을 비교할 때는 시드뿐 아니라 학습률도 저마다 맞춰 보아야 함
    # - 'falling' 그래프: 평균(Q)은 실제로는 잘 나오지 않는 값일 수 있음. DQN은 이 평균만 알 수 있음
