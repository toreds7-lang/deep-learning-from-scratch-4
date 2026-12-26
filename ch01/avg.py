"""[보충] 1.3절 평균을 구하는 두 가지 방법

슬롯머신의 가치(보상의 기댓값)를 실제로 받은 보상의 평균으로 추정합니다.
- 기본 구현(식 1.1): 보상을 모두 저장해 두고 매번 다시 더합니다.
- 증분 구현(식 1.5): 이전 평균과 새 보상만으로 고칩니다.
      새 추정치 = 이전 추정치 + 갱신 폭 × (목표 - 이전 추정치)
  이 모양은 책 끝까지 계속 나옵니다.

예측해 보기: 같은 난수로 두 방법을 실행하면 출력이 같을까요, 다를까요?
"""
import numpy as np

# 기본 구현
np.random.seed(0)  # 시드 고정
rewards = []

for n in range(1, 11):  # 10번 플레이
    reward = np.random.rand()  # 보상(무작위수로 시뮬레이션)
    rewards.append(reward)
    Q = sum(rewards) / n
    print(Q)

print('---')

# 증분 구현
np.random.seed(0)
Q = 0

for n in range(1, 11):
    reward = np.random.rand()
    Q = Q + (reward - Q) / n  # [식 1.5]
    print(Q)


# [보충] 식 1.5를 한 줄씩 따라가기. 1/n이 작아질수록 새 보상 하나가 평균을 흔드는 힘이 약해짐
print('---')
print(' n   보상   이전 Q   보상-Q    1/n    새 Q')
np.random.seed(0)
old = 0
for n in range(1, 6):
    r = np.random.rand()
    new = old + (r - old) / n
    print(f'{n:2d}  {r:.3f}   {old:.3f}   {r - old:+.3f}   {1 / n:.3f}   {new:.3f}')
    old = new
