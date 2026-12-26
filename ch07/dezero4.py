"""[보충] 7.3절 신경망

직선으로는 사인 곡선 모양의 데이터를 맞출 수 없습니다. 선형 변환 사이에 활성화 함수(여기서는 시그모이드)를 넣으면
곡선도 표현할 수 있습니다. dezero3.py에서 손으로 하던 일은 DeZero의 도구가 대신합니다.
- W, b 만들기 → L.Linear   - 매개변수 모으기 → Model   - W.data -= lr * W.grad.data → optimizers.SGD

예측해 보기: 손실은 꾸준히 줄어들까요? 데이터에 노이즈가 있는데 0까지 줄어들 수 있을까요?
"""
import numpy as np
np.int = int  # [변경] NumPy 1.24부터 없어진 이름. DeZero가 임포트될 때 필요함
import matplotlib.pyplot as plt
from dezero import Model
from dezero import optimizers  # 옵티마이저들이 들어 있는 패키지 임포트
import dezero.layers as L
import dezero.functions as F

# 데이터셋 생성
np.random.seed(0)
x = np.random.rand(100, 1)
y = np.sin(2 * np.pi * x) + np.random.rand(100, 1)

lr = 0.2
iters = 10000

class TwoLayerNet(Model):
    def __init__(self, hidden_size, out_size):
        super().__init__()
        self.l1 = L.Linear(hidden_size)
        self.l2 = L.Linear(out_size)

    def forward(self, x):
        y = F.sigmoid(self.l1(x))
        y = self.l2(y)
        return y

model = TwoLayerNet(10, 1)
optimizer = optimizers.SGD(lr)  # 옵티마이저 생성
optimizer.setup(model)          # 최적화할 모델을 옵티마이저에 등록

for i in range(iters):
    y_pred = model(x)
    loss = F.mean_squared_error(y, y_pred)

    model.cleargrads()
    loss.backward()

    optimizer.update()  # 옵티마이저로 매개변수 갱신
    if i % 1000 == 0:
        print(loss.data)

# [보충] 손실이 좋은 값인지 판단할 기준 두 가지. 노이즈가 있으므로 손실은 0이 될 수 없음
A = np.hstack([x, np.ones_like(x)])
line = A @ np.linalg.lstsq(A, y, rcond=None)[0]
print(f'가장 좋은 직선의 손실        : {np.mean((line - y) ** 2):.4f}')
print(f'진짜 곡선 sin(2πx)+0.5의 손실: {np.mean((np.sin(2 * np.pi * x) + 0.5 - y) ** 2):.4f}')
print(f'학습한 신경망의 손실         : {np.mean((model(x).data - y) ** 2):.4f}')

# 그래프로 시각화([그림 7-12]와 같음)
plt.scatter(x, y, s=10)
plt.xlabel('x')
plt.ylabel('y')
t = np.arange(0, 1, .01)[:, np.newaxis]
y_pred = model(t)
plt.plot(t, y_pred.data, color='r')
plt.show()
