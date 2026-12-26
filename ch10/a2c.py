"""10.2.1절 A3C, A2C: 여러 환경에서 동시에 배우기

책의 10장에는 코드가 없어서 ch10의 파일은 모두 새로 썼습니다(설명이 더 많은 노트북: notebooks/10_advanced_algorithms.ipynb).
주석의 [8장], [9장]은 그 장에서 가져온 방법이고, ★은 그 알고리즘의 핵심이 되는 줄입니다.

9장의 행위자-비평자(ch09/actor_critic.py)에서 바뀌는 것
- 환경 1개 → 여러 개. 같은 순간에도 환경마다 상황이 다르므로 데이터가 저절로 골고루 섞입니다.
- 한 걸음 앞의 목표 → 모은 걸음 끝까지 내다보는 n단계 목표
- 신경망 2개 → 첫 층을 함께 쓰는 신경망 1개. 손실도 하나로 합칩니다.
      손실 = -A × log(행동의 확률) + 0.5 × (비평자의 제곱 오차) - 0.01 × (엔트로피)
  A는 어드밴티지(예상보다 얼마나 좋았나)로, 9장의 TD 오차 δ와 같은 역할입니다.

예측해 보기: 총 걸음 수가 같다면 환경이 8개일 때 무엇이 좋아질까요? 필요한 걸음 수일까요, 걸리는 시간일까요?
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


class VecEnv:  # 카트 폴 여러 개를 한꺼번에 움직이는 도구
    def __init__(self, num_envs, seed=0):
        self.envs = [gym.make('CartPole-v0') for _ in range(num_envs)]
        self.states = np.stack([env.reset(seed=seed + i)[0] for i, env in enumerate(self.envs)])
        self.scores = np.zeros(num_envs)  # 진행 중인 에피소드의 총 보상
        self.steps = 0                    # 모든 환경에서 움직인 걸음 수의 합
        self.history = []                 # 끝난 에피소드마다 (그때까지의 걸음 수, 총 보상)

    def step(self, actions):
        rewards = np.zeros(len(self.envs), dtype=np.float32)
        dones = np.zeros(len(self.envs), dtype=np.float32)
        for i, env in enumerate(self.envs):
            state, reward, terminated, truncated, _ = env.step(actions[i])
            self.steps += 1
            self.scores[i] += reward
            rewards[i] = reward
            if terminated | truncated:  # 끝난 환경만 바로 새 에피소드를 시작
                dones[i] = 1
                self.history.append((self.steps, self.scores[i]))
                self.scores[i] = 0
                state = env.reset()[0]
            self.states[i] = state
        return self.states.copy(), rewards, dones


class ActorCriticNet(Model):  # 행위자와 비평자가 첫 층을 함께 쓴다
    def __init__(self, action_size=2):
        super().__init__()
        self.l1 = L.Linear(128)             # 공유하는 층
        self.l_pi = L.Linear(action_size)   # 행위자의 출력층
        self.l_v = L.Linear(1)              # 비평자의 출력층

    def forward(self, x):
        h = F.relu(self.l1(x))
        log_pi = F.log_softmax(self.l_pi(h))  # log π(a|s): 소프트맥스와 로그를 한 번에 계산
        v = self.l_v(h)
        return log_pi, v


class A2CAgent:
    def __init__(self, lr=0.001):
        self.gamma = 0.98
        self.action_size = 2
        self.net = ActorCriticNet(self.action_size)
        self.optimizer = optimizers.Adam(lr).setup(self.net)

    def get_actions(self, states):  # 환경 여러 개의 행동을 한 번에 고름
        with dezero.no_grad():
            log_pi, _ = self.net(states)
        probs = np.exp(log_pi.data)
        return np.array([np.random.choice(self.action_size, p=p) for p in probs])

    def compute_returns(self, rewards, dones, last_states):  # n단계 목표를 뒤에서부터 계산
        with dezero.no_grad():
            _, v = self.net(last_states)
        G = v.data[:, 0]  # 마지막 상태 뒤의 수익은 비평자의 추정치로 대신함
        returns = []
        for reward, done in zip(reversed(rewards), reversed(dones)):
            G = reward + self.gamma * G * (1 - done)  # ★ [9장] REINFORCE의 G = r + γG와 같은 꼴
            returns.insert(0, G)
        return np.stack(returns)

    def losses(self, states, actions, returns):
        n = len(states)
        log_pi, v = self.net(states)
        log_prob = log_pi[np.arange(n), actions]      # 실제로 한 행동의 log π
        loss_v = F.mean_squared_error(v.reshape(n), returns)
        entropy = -F.sum(F.exp(log_pi) * log_pi) / n  # 확률이 고를수록 큼
        return log_prob, v.data[:, 0], loss_v, entropy

    def step_optimizer(self, loss_pi, loss_v, entropy):
        loss = loss_pi + 0.5 * loss_v - 0.01 * entropy  # 신경망이 하나이므로 손실도 하나로 합침
        self.net.cleargrads()
        loss.backward()
        self.optimizer.update()

    def update(self, states, actions, returns):
        log_prob, v, loss_v, entropy = self.losses(states, actions, returns)
        advantage = returns - v                               # ★ 예상보다 얼마나 좋았나(고정된 숫자)
        loss_pi = -F.sum(log_prob * advantage) / len(states)  # [9장] -log π × 가중치
        self.step_optimizer(loss_pi, loss_v, entropy)


def train(agent, num_envs, horizon, total_steps, seed=0):
    env = VecEnv(num_envs, seed)
    state = env.states.copy()
    start, report = time.time(), 10000
    while env.steps < total_steps:
        # ★ (1) 환경 num_envs개에서 horizon걸음씩 경험을 모음
        states, actions, rewards, dones = [], [], [], []
        for _ in range(horizon):
            action = agent.get_actions(state)
            next_state, reward, done = env.step(action)
            states.append(state)
            actions.append(action)
            rewards.append(reward)
            dones.append(done)
            state = next_state

        # (2) 모은 경험을 한 덩어리로 펴서 학습하고 버림
        returns = agent.compute_returns(rewards, dones, state)
        agent.update(np.concatenate(states), np.concatenate(actions), returns.reshape(-1))

        if env.steps >= report:
            recent = np.mean([score for _, score in env.history[-20:]])
            print(f'  {report:6d}걸음 ({time.time() - start:3.0f}초): 최근 20 에피소드의 평균 {recent:.1f}')
            report += 10000
    return np.array(env.history)  # (에피소드 수, 2): 걸음 수, 총 보상


def plot_history(history, label, window=20):  # 가로축: 걸음 수, 세로축: 최근 20 에피소드의 평균
    plt.plot(history[window - 1:, 0], moving_average(history[:, 1], window), label=label)
    plt.xlabel('Environment steps')
    plt.ylabel('Total Reward (average of last 20)')


if __name__ == '__main__':
    # 이어지는 데이터와 섞인 데이터의 비교(막대의 각도)
    set_seed()
    env = VecEnv(num_envs=8)
    for _ in range(50):  # 환경마다 다른 상황이 되도록 잠시 무작위로 움직임
        env.step(np.random.randint(0, 2, size=8))
    same_moment = env.states[:, 2].copy()
    in_a_row = []
    for _ in range(8):
        in_a_row.append(env.states[4, 2])
        env.step(np.random.randint(0, 2, size=8))
    print('환경 1개에서 이어지는 8걸음:', ' '.join(f'{angle:+.2f}' for angle in in_a_row))
    print('환경 8개의 같은 순간       :', ' '.join(f'{angle:+.2f}' for angle in same_moment))

    # 환경 1개와 8개의 비교. 환경이 8개면 한 번에 배우는 데이터가 8배이므로 학습률도 키움
    for num_envs, lr in [(1, 0.001), (8, 0.003)]:
        print(f'환경 {num_envs}개로 학습')
        set_seed()
        history = train(A2CAgent(lr), num_envs, horizon=5, total_steps=60000)
        plot_history(history, f'A2C, {num_envs} env(s)')
    plt.legend()
    plt.show()

    # 결과 읽는 법 (시드 다섯 개로 확인)
    # - 필요한 걸음 수는 줄지 않음. 오히려 환경 1개가 평균 150에 조금 먼저 닿음
    # - 걸리는 시간은 4분의 1 정도로 줄어듦. 신경망을 고치는 횟수가 12,000번에서 1,500번으로 줄기 때문
    # - 어느 쪽이든 150에 닿은 뒤에도 크게 출렁임. 이 문제를 ppo.py에서 풂
