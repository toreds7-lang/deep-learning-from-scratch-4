"""10.3.2절 Noisy Network: 탐색의 정도까지 배우기

ε-탐욕 정책은 어떤 상태에서든 똑같이 10%를 무작위로 행동합니다. ε을 얼마로 둘지, 언제 줄일지도 사람이 정해야 합니다.
Noisy Network는 행동이 아니라 신경망의 가중치에 잡음을 넣고, 잡음의 크기 σ도 배웁니다.
      w = μ + σ × (표준 정규 분포의 난수)
두 행동의 Q 값이 비슷하면 잡음 때문에 순서가 뒤집혀 탐색이 되고, 차이가 크면 뒤집히지 않습니다.

8장의 DQN(ch08/dqn.py)에서 바뀌는 것
- QNet의 뒤쪽 두 층: L.Linear → NoisyLinear
- ε = 0. 탐색은 가중치의 잡음이 맡음

두 알고리즘을 차례로 학습하므로 1분 30초쯤 걸립니다.

예측해 보기: 사람이 줄여 주지 않아도 탐색이 저절로 줄어들까요? 줄어든다면 어떤 상태에서 많이 남을까요?
"""
if '__file__' in globals():
    import os, sys
    sys.path.append(os.path.join(os.path.dirname(__file__), '..'))
import numpy as np
np.int = int  # NumPy 1.24부터 없어진 이름. DeZero가 임포트될 때 필요함
import matplotlib.pyplot as plt
from dezero import Layer, Model, Parameter
import dezero.functions as F
import dezero.layers as L
from common.utils import moving_average, set_seed
from ch08.dqn import DQNAgent  # [8장]
from ch10.categorical_dqn import train_dqn, greedy_scores


class NoisyLinear(Layer):  # 가중치에 학습할 수 있는 잡음을 넣은 선형 층
    noise_on = True  # 실력을 잴 때는 False로 바꿔 잡음을 끔

    def __init__(self, in_size, out_size, sigma0=0.5):
        super().__init__()
        bound = 1 / np.sqrt(in_size)
        self.in_size, self.out_size = in_size, out_size
        self.W_mu = Parameter(np.random.uniform(-bound, bound, (in_size, out_size)).astype(np.float32))
        self.b_mu = Parameter(np.zeros(out_size, dtype=np.float32))
        self.W_sigma = Parameter(np.full((in_size, out_size), sigma0 * bound, dtype=np.float32))
        self.b_sigma = Parameter(np.full(out_size, sigma0 * bound, dtype=np.float32))

    def forward(self, x):
        eps_in, eps_out = self.sample(self.in_size), self.sample(self.out_size)
        W = self.W_mu + self.W_sigma * np.outer(eps_in, eps_out)  # ★ w = μ + σ × 난수
        b = self.b_mu + self.b_sigma * eps_out
        return F.linear(x, W, b)

    def sample(self, size):  # 실행할 때마다 새 잡음을 뽑음. 가중치마다 뽑지 않고 입력 쪽과 출력 쪽만 뽑아 곱함
        if not NoisyLinear.noise_on:
            return np.zeros(size, dtype=np.float32)
        eps = np.random.randn(size).astype(np.float32)
        return np.sign(eps) * np.sqrt(np.abs(eps))


class NoisyQNet(Model):  # QNet에서 뒤의 두 층만 바꿈
    def __init__(self, action_size):
        super().__init__()
        self.l1 = L.Linear(128)
        self.l2 = NoisyLinear(128, 128)
        self.l3 = NoisyLinear(128, action_size)

    def forward(self, x):
        x = F.relu(self.l1(x))
        x = F.relu(self.l2(x))
        x = self.l3(x)
        return x


class NoisyDQNAgent(DQNAgent):
    def __init__(self):
        super().__init__()
        self.epsilon = 0  # ★ ε-탐욕 탐색을 끔. 탐색은 가중치의 잡음이 맡음
        self.qnet = NoisyQNet(self.action_size)
        self.qnet_target = NoisyQNet(self.action_size)
        self.optimizer.setup(self.qnet)


def explore_rate(agent, state, n=1000):  # 같은 상태에서 n번 고를 때, 가장 자주 고른 행동과 다른 행동을 고른 비율
    actions = [agent.get_action(np.array(state, dtype=np.float32)) for _ in range(n)]
    return min(np.mean(actions), 1 - np.mean(actions))


if __name__ == '__main__':
    for name, agent_class in [('DQN', DQNAgent), ('Noisy DQN', NoisyDQNAgent)]:
        print(name)
        set_seed()
        agent = agent_class()
        history = train_dqn(agent)
        NoisyLinear.noise_on = False
        scores = greedy_scores(agent)
        NoisyLinear.noise_on = True
        print(f'  탐색 없이 20번: 평균 {np.mean(scores):.1f}, 가장 나쁜 판 {min(scores):.0f}')
        plt.plot(range(19, len(history)), moving_average(history, 20), label=name)

    # 탐색은 얼마나 남아 있을까? ε-탐욕(ε = 0.1)이라면 상태와 상관없이 언제나 5%
    set_seed()
    untrained = NoisyDQNAgent()
    cases = {'똑바로 멈춰 있음': [0, 0, 0, 0], '3도 기울어짐': [0, 0, 0.05, 0.0],
             '6도, 쓰러지는 중': [0, 0, 0.105, 1.0], '11도, 빠르게 쓰러지는 중': [0, 0, 0.192, 2.0]}
    print('다른 행동을 고른 비율   학습 전 -> 학습 후')
    for title, state in cases.items():
        print(f'  {explore_rate(untrained, state):6.1%} -> {explore_rate(agent, state):6.1%}   {title}')
    for layer in ('l2', 'l3'):
        before, after = [np.abs(getattr(a.qnet, layer).W_sigma.data).mean() for a in (untrained, agent)]
        print(f'  {layer}의 평균 σ: {before:.4f} -> {after:.4f}')

    plt.xlabel('Episode')
    plt.ylabel('Total Reward (average of last 20)')
    plt.legend()
    plt.show()

    # 결과 읽는 법
    # - 사람이 ε을 줄이지 않았는데도 탐색이 저절로 줄어듦. 그나마 남은 탐색은 어느 쪽으로 밀어도 괜찮은 상태에 있음
    # - 카트 폴에서는 DQN보다 빠르지 않음(시드 다섯 개로 확인). 조금만 무작위로 움직여도 필요한 상황을 만나기 때문.
    #   논문에서는 아타리 게임 여러 개에서 점수가 크게 올랐음
