"""[보충] 7.2절 선형 회귀

데이터에 가장 잘 맞는 직선 y = Wx + b를 찾습니다. '잘 맞는다'는 것은 손실(평균 제곱 오차, 식 7.2)이 작다는 뜻입니다.
학습의 네 단계는 신경망에서도 그대로입니다: 순전파 → cleargrad() → backward() → 매개변수 갱신

예측해 보기: 데이터는 5 + 2x + (0~1 난수)로 만듭니다. W와 b는 각각 얼마가 될까요? 난수 부분에 주의하세요.
"""
import numpy as np
np.int = int  # [변경] NumPy 1.24부터 없어진 이름. DeZero가 임포트될 때 필요함
import matplotlib.pyplot as plt
from dezero import Variable
import dezero.functions as F

# 토이 데이터셋
np.random.seed(0)
x = np.random.rand(100, 1)
y = 5 + 2 * x + np.random.rand(100, 1)
x, y = Variable(x), Variable(y)  # 생략 가능

# 매개변수 정의
W = Variable(np.zeros((1, 1)))
b = Variable(np.zeros(1))

# 예측 함수
def predict(x):
    y = F.matmul(x, W) + b  # 행렬의 곱으로 여러 데이터 일괄 계산
    return y

# 평균 제곱 오차(식 7.2) 계산 함수
def mean_squared_error(x0, x1):
    diff = x0 - x1
    return F.sum(diff ** 2) / len(diff)

# 경사 하강법으로 매개변수 갱신
lr = 0.1
iters = 100

for i in range(iters):
    y_pred = predict(x)
    loss = mean_squared_error(y, y_pred)
    # 또는 loss = F.mean_squared_error(y, y_pred)

    W.cleargrad()
    b.cleargrad()
    loss.backward()

    W.data -= lr * W.grad.data
    b.data -= lr * b.grad.data

    if i % 10 == 0:  # 10회 반복마다 출력
        print(loss.data)

print('====')
print('W =', W.data)
print('b =', b.data)

# [보충] 최소제곱법으로 계산한 정답과 비교. b가 5가 아니라 5.5에 가까운 이유는 0~1 난수의 평균이 0.5이기 때문
A = np.hstack([x.data, np.ones_like(x.data)])
best_W, best_b = np.linalg.lstsq(A, y.data[:, 0], rcond=None)[0]
print(f'최소제곱법의 정답: W = {best_W:.3f}, b = {best_b:.3f}, '
      f'손실 = {np.mean((A @ [best_W, best_b] - y.data[:, 0]) ** 2):.4f}')

# [그림 7-9] 학습 후 모델
plt.scatter(x.data, y.data, s=10)
plt.xlabel('x')
plt.ylabel('y')
t = np.arange(0, 1, .01)[:, np.newaxis]
y_pred = predict(t)
plt.plot(t, y_pred.data, color='r')
plt.show()
