"""연습 상대: 빈칸 중 아무 데나 둡니다."""
import numpy as np

ABOUT = "무작위"


class Agent:
    def __init__(self, weights=None):
        pass

    def act(self, state):
        return int(np.random.choice(np.flatnonzero(state.reshape(-1) == 0)))
