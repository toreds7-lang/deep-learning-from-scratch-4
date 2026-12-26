"""[보충] 5.5절 중요도 샘플링

알고 싶은 것은 분포 pi의 기댓값인데, 가진 샘플은 다른 분포 b에서 나왔다고 합시다.
샘플마다 가중치 ρ = pi(x) / b(x)를 곱하면 pi의 기댓값을 구할 수 있습니다(식 5.7).
이 생각은 부록 A의 오프-정책 몬테카를로법, 6.3절의 오프-정책 SARSA, 10장의 PPO에 다시 나옵니다.

예측해 보기: 중요도 샘플링의 평균은 참값 2.7에 가까울까요? 분산은 몬테카를로법보다 클까요, 작을까요?
"""
import numpy as np

x = np.array([1, 2, 3])         # 확률 변수
pi = np.array([0.1, 0.1, 0.8])  # 확률 분포

# =========== 기댓값의 참값 계산 ==================
e = np.sum(x * pi)
print('참값(E_pi[x]):', e)

# =========== 몬테카를로법으로 계산 ==================
n = 100  # 샘플 개수
samples = []
for _ in range(n):
    s = np.random.choice(x, p=pi)  # pi를 이용한 샘플링
    samples.append(s)

mean = np.mean(samples)  # 샘플들의 평균
var = np.var(samples)    # 샘플들의 분산
print('몬테카를로법: {:.2f} (분산: {:.2f})'.format(np.mean(samples), np.var(samples)))

# =========== 중요도 샘플링으로 계산 ===========
b = np.array([0.2, 0.2, 0.6])  #b = np.array([1/3, 1/3, 1/3])
samples = []
for _ in range(n):
    idx = np.arange(len(b))         # b의 인덱스([0, 1, 2])
    i = np.random.choice(idx, p=b)  # b를 사용하여 샘플링
    s = x[i]
    rho = pi[i] / b[i]              # 가중치
    samples.append(rho * s)         # 샘플 데이터에 가중치를 곱해 저장
    
mean = np.mean(samples)
var = np.var(samples)
print('중요도 샘플링: {:.2f} (분산: {:.2f})'.format(np.mean(samples), np.var(samples)))


# [보충] b가 pi와 다를수록 분산이 커지는지 샘플링 없이 정확한 값으로 확인
print('---')
for name, b in [('b = pi', pi), ('b = [0.2, 0.2, 0.6]', np.array([0.2, 0.2, 0.6])), ('b = [1/3, 1/3, 1/3]', np.ones(3) / 3)]:
    rho = pi / b
    mean = np.sum(b * rho * x)
    var = np.sum(b * (rho * x - mean) ** 2)
    print(f'{name:20s} ρx = {(rho * x).round(2)}   평균: {mean:.2f}   분산: {var:.2f}')
# 평균은 언제나 2.70. 분산은 드물게 나오는 큰 값(균등 분포에서는 7.2) 때문에 커짐
