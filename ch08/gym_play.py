"""[보충] 8.1절 카트 폴과 랜덤 에이전트

상태 4개: 카트의 위치, 카트의 속도, 막대의 각도, 막대의 각속도      행동 2개: 0 = 왼쪽으로 밀기, 1 = 오른쪽으로 밀기
보상은 버틴 걸음마다 1입니다. 막대가 12도 넘게 기울거나, 카트가 화면 밖으로 나가거나, 200걸음을 채우면 끝납니다.

예측해 보기: 아무렇게나 밀면 몇 걸음이나 버틸까요?
"""
import numpy as np
import gymnasium as gym  # [변경] 책: import gym (Gym의 후속 패키지)
gym.logger.min_level = gym.logger.ERROR  # [보충] 'CartPole-v0은 옛 버전'이라는 경고를 숨김


env = gym.make('CartPole-v0', render_mode='human')
state = env.reset()[0]
done = False

while not done:  # 에피소드가 끝날 때까지 반복
    env.render()  # 진행 과정 시각화
    action = np.random.choice([0, 1])  # 행동 선택(무작위)
    next_state, reward, terminated, truncated, info = env.step(action)
    done = terminated | truncated      # 둘 중 하나만 True면 에피소드 종료
env.close()

# [보충] 화면 없이 500번 되풀이해 랜덤 에이전트의 평균 실력을 잼. 앞으로 나올 결과는 이 값과 비교하세요
env = gym.make(env.spec.id)
lengths = []
for _ in range(500):
    env.reset()
    n, finished = 0, False
    while not finished:
        _, _, terminated, truncated, _ = env.step(np.random.choice([0, 1]))
        finished = terminated | truncated
        n += 1
    lengths.append(n)
print(f'랜덤 에이전트 500번: 평균 {np.mean(lengths):.1f}걸음, 최대 {max(lengths)}걸음')
