"""여러 장에서 함께 쓰는 함수

- argmax, greedy_probs: 5, 6장의 ε-탐욕 정책
- plot_total_reward: 9장의 학습 곡선
- moving_average, set_seed: [보충] 학습 곡선의 추세 보기, 결과 재현
"""
import random
import numpy as np
import matplotlib.pyplot as plt


def argmax(xs):
    """가장 큰 값의 위치. 여러 개면 그중 하나를 무작위로 고름(np.argmax는 언제나 첫 번째를 고름)"""
    idxes = [i for i, x in enumerate(xs) if x == max(xs)]
    if len(idxes) == 1:
        return idxes[0]
    elif len(idxes) == 0:
        return np.random.choice(len(xs))

    selected = np.random.choice(idxes)
    return selected


def greedy_probs(Q, state, epsilon=0, action_size=4):
    """ε-탐욕 정책의 행동 확률. 탐욕 행동은 (1 - ε) + ε/4, 나머지는 ε/4"""
    qs = [Q[(state, action)] for action in range(action_size)]
    max_action = argmax(qs)  # OR np.argmax(qs)
    base_prob = epsilon / action_size
    action_probs = {action: base_prob for action in range(action_size)}  #{0: ε/4, 1: ε/4, 2: ε/4, 3: ε/4}
    action_probs[max_action] += (1 - epsilon)
    return action_probs


def moving_average(values, window):  # [보충] 최근 window개의 평균(들쭉날쭉한 학습 곡선의 추세를 볼 때 사용)
    return np.convolve(values, np.ones(window) / window, mode='valid')


def set_seed(seed=0):  # [보충] NumPy와 random의 난수를 고정(환경의 난수는 env.reset(seed=...)으로 따로 고정)
    np.random.seed(seed)
    random.seed(seed)


def plot_total_reward(reward_history, window=None):  # [변경] window를 주면 최근 평균도 함께 그림
    plt.xlabel('Episode')
    plt.ylabel('Total Reward')
    if window is None:
        plt.plot(range(len(reward_history)), reward_history)
    else:  # [보충]
        plt.plot(range(len(reward_history)), reward_history, color='#c9ced6', lw=0.8, label='each episode')
        plt.plot(range(window - 1, len(reward_history)), moving_average(reward_history, window),
                 lw=2, label=f'average of last {window}')
        plt.legend()
    plt.show()
