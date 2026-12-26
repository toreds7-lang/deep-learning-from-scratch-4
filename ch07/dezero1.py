"""[보충] 7.1.2절 DeZero 기초: 벡터의 내적과 행렬의 곱

신경망 계산의 대부분은 행렬의 곱입니다. DeZero에서는 배열을 Variable로 감싸서 계산합니다.
Variable은 값(data)과 함께 계산 과정을 기억하므로 나중에 미분을 자동으로 구할 수 있습니다.

예측해 보기: 두 출력을 손으로 먼저 계산해 보세요.
"""
import numpy as np
np.int = int  # [변경] NumPy 1.24부터 없어진 이름. DeZero가 임포트될 때 필요함
from dezero import Variable
import dezero.functions as F

# 벡터의 내적
a = np.array([1, 2, 3])
b = np.array([4, 5, 6])
a, b = Variable(a), Variable(b)  # 생략 가능
c = F.matmul(a, b)
print(c)

# 행렬의 곱
a = np.array([[1, 2], [3, 4]])
b = np.array([[5, 6], [7, 8]])
c = F.matmul(a, b)
print(c)


# [보충] 내적: 1x4 + 2x5 + 3x6 = 32,  행렬 곱의 왼쪽 위: [1, 2]와 [5, 7]의 내적이므로 1x5 + 2x7 = 19
print(c.shape, type(c), type(c.data))  # 결과도 Variable. 안에 든 배열은 c.data로 꺼냄
