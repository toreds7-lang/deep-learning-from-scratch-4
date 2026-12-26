"""[보충] 1.4절 밴디트 알고리즘 (ε-탐욕 정책)

지금까지 가장 좋아 보이는 기계만 고르면(활용) 진짜 좋은 기계를 놓칠 수 있습니다.
그래서 확률 ε으로는 아무 기계나 골라 봅니다(탐색).

예측해 보기: 1000번 플레이하면 총 보상은 몇 점쯤일까요? 승률 그래프는 처음과 끝이 어떻게 다를까요?
실행할 때마다 기계의 승률을 새로 정하므로 결과가 달라집니다. 여러 번 실행해 보세요.
"""
import numpy as np
import matplotlib.pyplot as plt


class Bandit:
    def __init__(self, arms=10):  # arms = 슬롯머신 대수
        self.rates = np.random.rand(arms)  # 슬롯머신 각각의 승률 설정(무작위)

    def play(self, arm):
        rate = self.rates[arm]
        if rate > np.random.rand():
            return 1
        else:
            return 0


class Agent:
    def __init__(self, epsilon, action_size=10):
        self.epsilon = epsilon  # 무작위로 행동할 확률(탐색 확률)
        self.Qs = np.zeros(action_size)
        self.ns = np.zeros(action_size)

    # 슬롯머신의 가치 추정
    def update(self, action, reward):
        self.ns[action] += 1
        self.Qs[action] += (reward - self.Qs[action]) / self.ns[action]

    # 행동 선택(ε-탐욕 정책)
    def get_action(self):
        if np.random.rand() < self.epsilon:
            return np.random.randint(0, len(self.Qs))  # 무작위 행동 선택
        return np.argmax(self.Qs)  # 탐욕 행동 선택


if __name__ == '__main__':
    steps = 1000
    epsilon = 0.1

    bandit = Bandit()
    agent = Agent(epsilon)
    total_reward = 0
    total_rewards = []  # 보상 합
    rates = []          # 승률

    for step in range(steps):
        action = agent.get_action()   # 행동 선택
        reward = bandit.play(action)  # 실제로 플레이하고 보상을 받음
        agent.update(action, reward)  # 행동과 보상을 통해 학습
        total_reward += reward

        total_rewards.append(total_reward)       # 현재까지의 보상 합 저장
        rates.append(total_reward / (step + 1))  # 현재까지의 승률 저장

    print(total_reward)

    # [보충] 에이전트의 추정치와 진짜 승률 비교(진짜 승률은 에이전트가 볼 수 없는 값)
    print('기계  진짜 승률  추정 가치  플레이 횟수')
    for arm, true_rate in enumerate(bandit.rates):
        best = '  <- 가장 좋은 기계' if arm == np.argmax(bandit.rates) else ''
        print(f'{arm:3d} {true_rate:9.2f} {agent.Qs[arm]:10.2f} {agent.ns[arm]:10.0f}{best}')
    # 적게 플레이한 기계의 추정치는 부정확함. 목표는 모든 승률을 아는 것이 아니라 좋은 기계를 찾아 많이 쓰는 것

    # [그림 1-12] 단계별 보상 총합
    plt.ylabel('Total reward')
    plt.xlabel('Steps')
    plt.plot(total_rewards)
    plt.show()

    # [그림 1-13] 단계별 승률
    plt.ylabel('Rates')
    plt.xlabel('Steps')
    plt.plot(rates)
    plt.show()
