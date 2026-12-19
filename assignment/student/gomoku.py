"""9×9 오목 환경 — 고치지 마세요. 대회에서는 원본 gomoku.py를 씁니다.

교재의 GridWorld처럼 reset()과 step()으로 움직입니다.

    env = Gomoku()
    state = env.reset()
    next_state, reward, done = env.step(action)

state   9×9 배열. 항상 "지금 둘 차례인 사람"이 본 판입니다.
        1 = 내 돌, -1 = 상대 돌, 0 = 빈칸
action  0~80. 행 y, 열 x의 칸은 y * 9 + x 입니다.
reward  방금 둔 사람이 받는 보상. 이기면 1, 그 밖에는 0입니다.

규칙: 흑이 먼저 둡니다. 다섯 개 이상을 먼저 이으면 이깁니다(금수 없음).
      판이 가득 차면 무승부입니다.
"""
import numpy as np

SIZE = 9               # 판의 한 변
WIN = 5                # 이어야 하는 돌의 수
ACTIONS = SIZE * SIZE  # 행동의 개수(81)
TIME_LIMIT = 1.0       # 대회에서 한 수에 쓸 수 있는 시간(초)

DIRECTIONS = ((0, 1), (1, 0), (1, 1), (1, -1))


class Gomoku:
    def __init__(self):
        self.reset()

    def reset(self):
        self.board = np.zeros((SIZE, SIZE), dtype=np.int8)  # 1 = 흑, -1 = 백
        self.turn = 1       # 지금 둘 차례 (1 = 흑, -1 = 백)
        self.winner = 0     # 1 = 흑 승, -1 = 백 승, 0 = 승자 없음
        self.done = False
        self.line = []      # 이긴 쪽이 이은 칸들
        return self.state()

    def state(self):
        """지금 둘 차례인 사람이 본 판(복사본)을 돌려줍니다."""
        return self.board * self.turn

    def legal_actions(self):
        """둘 수 있는 행동(빈칸)의 번호를 배열로 돌려줍니다."""
        return np.flatnonzero(self.board.reshape(-1) == 0)

    def step(self, action):
        y, x = divmod(int(action), SIZE)
        if self.done:
            raise ValueError("이미 끝난 판입니다.")
        if not (0 <= y < SIZE) or self.board[y, x] != 0:
            raise ValueError(f"둘 수 없는 자리입니다: {action}")

        self.board[y, x] = self.turn
        self.line = self._find_line(y, x)
        reward = 0.0
        if self.line:
            self.done, self.winner, reward = True, self.turn, 1.0
        elif self.board.all():
            self.done = True
        self.turn = -self.turn
        return self.state(), reward, self.done

    def copy(self):
        """지금 판을 복사합니다. 몇 수 앞을 내다볼 때 씁니다."""
        new = Gomoku.__new__(Gomoku)
        new.board, new.turn, new.winner = self.board.copy(), self.turn, self.winner
        new.done, new.line = self.done, list(self.line)
        return new

    @classmethod
    def from_state(cls, state):
        """act()가 받은 state로 환경을 만듭니다. 내 돌이 1, 내 차례인 판이 됩니다."""
        env = cls()
        env.board = np.array(state, dtype=np.int8)
        return env

    def render(self):
        """판을 글자로 출력합니다. ● 흑, ○ 백"""
        print("  " + " ".join(str(x) for x in range(SIZE)))
        for y, row in enumerate(self.board):
            print(y, " ".join("·●○"[v] for v in row))

    def _find_line(self, y, x):
        board, me = self.board, self.board[y, x]
        for dy, dx in DIRECTIONS:
            cells = [(y, x)]
            for sign in (1, -1):
                r, c = y + sign * dy, x + sign * dx
                while 0 <= r < SIZE and 0 <= c < SIZE and board[r, c] == me:
                    cells.append((r, c))
                    r, c = r + sign * dy, c + sign * dx
            if len(cells) >= WIN:
                return sorted(r * SIZE + c for r, c in cells)
        return []
