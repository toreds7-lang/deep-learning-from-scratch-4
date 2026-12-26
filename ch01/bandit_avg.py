"""[보충] 1.4.4절 알고리즘의 평균적인 특성

한 번의 실험 결과에는 운이 크게 섞여 있습니다. 1000단계짜리 실험을 200번 해서 평균을 내면 알고리즘의 실력이 보입니다.

예측해 보기
- 200번을 평균 낸 곡선은 bandit.py의 승률 곡선과 모양이 어떻게 다를까요?
- ε을 0.01이나 0.3으로 바꾸면 더 좋아질까요? (두 번째 그래프)
"""
import numpy as np
import matplotlib.pyplot as plt
from bandit import Bandit, Agent


runs = 200
steps = 1000
epsilon = 0.1
all_rates = np.zeros((runs, steps))  # (200, 1000) 형상 배열

for run in range(runs):  # 200번 실험
    bandit = Bandit()
    agent = Agent(epsilon)
    total_reward = 0
    rates = []

    for step in range(steps):
        action = agent.get_action()
        reward = bandit.play(action)
        agent.update(action, reward)
        total_reward += reward
        rates.append(total_reward / (step + 1))

    all_rates[run] = rates  # 보상 결과 기록

avg_rates = np.average(all_rates, axis=0)  # 각 단계의 평균 저장

# [그림 1-16] 단계별 승률(200번 실험 후 평균)
plt.ylabel('Rates')
plt.xlabel('Steps')
plt.plot(avg_rates)
plt.show()


# [보충] ε의 크기에 따른 비교(몇 초 걸림)
def average_rates(eps):
    rewards = np.zeros((runs, steps))
    for i in range(runs):
        b, a = Bandit(), Agent(eps)
        for t in range(steps):
            arm = a.get_action()
            rewards[i, t] = b.play(arm)
            a.update(arm, rewards[i, t])
    return (rewards.cumsum(axis=1) / np.arange(1, steps + 1)).mean(axis=0)


for eps in [0.01, 0.1, 0.3]:
    curve = average_rates(eps)
    print(f'epsilon = {eps:<4}  100단계: {curve[99]:.3f}   1000단계: {curve[-1]:.3f}')
    plt.plot(curve, label=f'epsilon = {eps}')
plt.ylabel('Rates')
plt.xlabel('Steps')
plt.legend()
plt.show()
# 0.01은 좋은 기계를 늦게 찾고, 0.3은 찾은 뒤에도 30%를 무작위로 써서 일찍 멈춤
