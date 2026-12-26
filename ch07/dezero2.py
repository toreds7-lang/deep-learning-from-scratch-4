"""[보충] 7.1.3절 최적화: 경사 하강법으로 최솟값 찾기

기울기는 함수의 값이 가장 빨리 커지는 방향입니다. 그 반대쪽으로 조금씩 움직이면 최솟값에 다가갑니다.
로젠브록 함수의 최솟값은 (1, 1)에 있습니다. 신경망의 학습도 똑같은 방법입니다.

예측해 보기: 시작점은 (0, 2)입니다. 10000번 반복한 뒤 정확히 (1, 1)에 도착할까요?
"""
import numpy as np
np.int = int  # [변경] NumPy 1.24부터 없어진 이름. DeZero가 임포트될 때 필요함
from dezero import Variable

def rosenbrock(x0, x1):
    y = 100 * (x1 - x0 ** 2) ** 2 + (x0 - 1) ** 2
    return y

x0 = Variable(np.array(0.0))
x1 = Variable(np.array(2.0))

iters = 10000  # 반복 횟수
lr = 0.001     # 학습률

for i in range(iters):  # 갱신 반복
    y = rosenbrock(x0, x1)

    # 이전 반복에서 더해진 미분 초기화
    x0.cleargrad()
    x1.cleargrad()

    # 미분(역전파)
    y.backward()

    # 변수 갱신
    x0.data -= lr * x0.grad.data
    x1.data -= lr * x1.grad.data

    if i + 1 in (1, 10, 100, 1000, 10000):  # [보충] 지나온 길. 처음에는 빠르게, 골짜기 바닥에 닿은 뒤에는 아주 천천히 움직임
        print(f'{i + 1:5d}번 반복: x0 = {float(x0.data):.3f}, x1 = {float(x1.data):.3f}')

print(x0, x1)
