"""10.2.3절 TRPO, PPO: 정책을 조금씩만 바꾸기

A2C(ch10/a2c.py)는 모은 데이터를 한 번 쓰고 버립니다. 같은 데이터로 여러 번 배우려면 5장의 중요도 샘플링이 필요합니다.
      비율 r = (새 정책이 그 행동을 할 확률) / (데이터를 모을 때의 확률)
그런데 이 방법은 두 정책이 비슷할 때만 믿을 수 있습니다.
- TRPO: 두 정책의 거리(KL 발산)가 정해진 범위를 넘지 않게 제약을 겁니다. 정확하지만 복잡합니다.
- PPO : 비율이 1±ε을 넘으면 더 이상 이득을 주지 않습니다. 간단해서 널리 쓰입니다.
      목적 함수 = min( r × A,  clip(r, 1-ε, 1+ε) × A )

A2C에서 바뀌는 것은 update()뿐입니다.

학습에는 30초쯤 걸립니다.

예측해 보기: 자르지 않고(no clip) 같은 데이터로 10번씩 배우면, 처음부터 못 배울까요? 배우다가 무너질까요?
"""
if '__file__' in globals():
    import os, sys
    sys.path.append(os.path.join(os.path.dirname(__file__), '..'))
import numpy as np
np.int = int  # NumPy 1.24부터 없어진 이름. DeZero가 임포트될 때 필요함
import matplotlib.pyplot as plt
import dezero
import dezero.functions as F
from common.utils import set_seed
from ch10.a2c import A2CAgent, train, plot_history


class PPOAgent(A2CAgent):
    def __init__(self, lr=0.001, epochs=10, batch_size=64, clip=0.2):
        super().__init__(lr)
        self.epochs = epochs          # 같은 데이터를 되풀이해서 쓰는 횟수
        self.batch_size = batch_size
        self.clip = clip              # ε. None이면 자르지 않음(비교 실험용)
        self.kl_history = []          # 갱신 한 번에 정책이 얼마나 바뀌었는지 기록

    def update(self, states, actions, returns):
        n = len(states)
        with dezero.no_grad():  # 갱신하기 전의 확률과 어드밴티지를 숫자로 저장해 둠
            old_log_pi, old_v = self.net(states)
        old_log_prob = old_log_pi.data[np.arange(n), actions]
        advantage = returns - old_v.data[:, 0]
        advantage = (advantage - advantage.mean()) / (advantage.std() + 1e-8)

        for _ in range(self.epochs):
            for idx in np.random.permutation(n).reshape(-1, self.batch_size):
                log_prob, _, loss_v, entropy = self.losses(states[idx], actions[idx], returns[idx])
                ratio = F.exp(log_prob - old_log_prob[idx])  # ★ 새 확률 / 옛 확률
                gain = ratio * advantage[idx]
                if self.clip is not None:
                    clipped = F.clip(ratio, 1 - self.clip, 1 + self.clip) * advantage[idx]
                    use_gain = gain.data < clipped.data       # ★ 원소마다 작은 쪽을 고름(min)
                    gain = gain * use_gain + clipped * (1 - use_gain)
                loss_pi = -F.sum(gain) / len(idx)
                self.step_optimizer(loss_pi, loss_v, entropy)

        with dezero.no_grad():  # 갱신 전후 정책의 거리(KL 발산)
            new_log_pi, _ = self.net(states)
        old, new = old_log_pi.data, new_log_pi.data
        self.kl_history.append((np.exp(old) * (old - new)).sum(axis=1).mean())


def show_clipping(eps=0.2):  # 클리핑이 하는 일을 숫자로 확인: 기울기가 0이면 확률을 더 바꾸지 않음
    print('어드밴티지   비율   자르기 전   PPO    기울기')
    for advantage in (2.0, -1.0):
        for r in (0.5, 1.0, 1.5):
            ratio = dezero.Variable(np.array(r))
            gain = ratio * advantage
            clipped = F.clip(ratio, 1 - eps, 1 + eps) * advantage
            objective = gain if gain.data < clipped.data else clipped
            objective.backward()
            print(f'{advantage:+8.0f} {r:8.1f} {r * advantage:+9.1f} {float(objective.data):+8.1f} {float(ratio.grad.data) + 0.0:+8.1f}')
    # 좋은 행동을 이미 충분히 올렸거나(+2, 1.5) 나쁜 행동을 이미 충분히 내렸으면(-1, 0.5) 기울기가 0


if __name__ == '__main__':
    show_clipping()

    agents = {  # 모두 환경 8개. A2C는 5걸음씩, 나머지는 128걸음씩 모음
        'A2C': (A2CAgent, dict(lr=0.003), 5),
        '10 epochs, no clip': (PPOAgent, dict(lr=0.003, clip=None), 128),
        '10 epochs + clip (PPO)': (PPOAgent, dict(lr=0.003, clip=0.2), 128),
    }
    for name, (agent_class, kwargs, horizon) in agents.items():
        print(name)
        set_seed()
        agent = agent_class(**kwargs)
        history = train(agent, num_envs=8, horizon=horizon, total_steps=60000)
        plot_history(history, name)
        if agent_class is PPOAgent:
            print(f'  갱신 한 번에 정책이 바뀐 정도(KL 발산)의 중앙값: {np.median(agent.kl_history):.4f}')
    plt.legend()
    plt.show()

    # 결과 읽는 법 (시드 다섯 개로 확인)
    # - 데이터를 되풀이해 쓰면 빨리 배움. 자르지 않은 쪽도 A2C보다 먼저 평균 150에 닿음
    # - 하지만 자르지 않으면 다섯 번 모두 150에 닿은 뒤 12~16점까지 무너짐
    # - PPO는 빠르면서도 안정적. 150에 닿은 뒤 142 아래로 내려간 적이 없음
    # - 두 실험에서 다른 것은 clip 하나뿐. ChatGPT를 만들 때 쓰인 RLHF에도 PPO가 쓰였음
