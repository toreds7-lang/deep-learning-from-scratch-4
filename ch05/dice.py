"""[보충] 5.1절 몬테카를로법의 기초: 주사위 눈의 합

주사위 두 개의 합의 기댓값을 구하는 방법은 두 가지입니다.
- 분포 모델: 확률을 모두 알고 계산합니다. 36가지 경우를 따지면 정확히 7입니다.
- 샘플 모델: 직접 던져 보고 평균을 냅니다. 확률을 몰라도 됩니다. 평균은 1장의 증분식으로 구합니다.

예측해 보기: 1000번째에 출력되는 값은 얼마쯤일까요? 처음 10개는 얼마나 흔들릴까요?
"""
import numpy as np


def sample(dices=2):
    x = 0
    for _ in range(dices):
        x += np.random.choice([1, 2, 3, 4, 5, 6])
    return x


trial = 1000
V, n = 0, 0

for _ in range(trial):
    s = sample()
    n += 1
    V += (s - V) / n
    print(V)


# [보충] 같은 실험을 5번 되풀이한 그래프. 모두 7로 모이지만, 흔들림이 1/10이 되려면 샘플이 100배 필요함
import matplotlib.pyplot as plt

print('---')
for run in range(5):
    totals = [sample() for _ in range(trial)]
    means = [np.mean(totals[:k]) for k in range(1, trial + 1)]  # k개까지의 평균
    print(f'{run + 1}번째 실험   10번: {means[9]:.2f}   100번: {means[99]:.2f}   1000번: {means[999]:.2f}')
    plt.plot(range(1, trial + 1), means, color='#257de0', alpha=0.45)
plt.axhline(7, color='#444444', lw=1, ls='--', label='true value = 7')
plt.xscale('log')
plt.xlabel('Number of samples (log scale)')
plt.ylabel('Average so far')
plt.legend()
plt.show()
