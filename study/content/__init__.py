"""전체 학습 과정(커리큘럼). 레슨 순서는 책의 순서를 따릅니다."""
from . import ch01, ch02_03, ch04, ch05, ch06, ch07, ch08, ch09, ch10

CHAPTERS = [
    ("1", "밴디트 문제", ch01.LESSONS),
    ("2", "마르코프 결정 과정", ch02_03.CH02),
    ("3", "벨만 방정식", ch02_03.CH03),
    ("4", "동적 프로그래밍", ch04.LESSONS),
    ("5", "몬테카를로법", ch05.LESSONS),
    ("6", "TD법", ch06.LESSONS),
    ("7", "신경망과 Q 러닝", ch07.LESSONS),
    ("8", "DQN", ch08.LESSONS),
    ("9", "정책 경사법", ch09.LESSONS),
    ("10", "한 걸음 더", ch10.LESSONS),
]
LESSONS = {l["id"]: l for _, _, ls in CHAPTERS for l in ls}
