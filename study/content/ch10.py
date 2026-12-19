from .dsl import *

D = "ch10_beyond.html"

LESSONS = [
    lesson(
        "ch10/overview", "한 걸음 더: 알고리즘 지도", "ch09/actor_critic.py", D, range(1, 24),
        "A2C, DDPG, PPO, 레인보우가 지금까지 배운 코드의 '어느 줄'을 바꾼 것인지 연결한다.",
        equations=[
            eq("a2c", "A3C · A2C: 병렬 행위자", r"\nabla_\theta J \approx \sum_{\text{여러 환경}} \sum_t [[d|\delta_t]]\,\nabla_\theta\log\pi_\theta(A_t\mid S_t)",
               {"d": T("어드밴티지. 지금 코드와 같고, 환경을 여러 개 동시에 돌려 상관을 줄인다.", "delta = target - v")}),
            eq("ppo", "PPO: 정책을 조금씩만", r"L^{\text{CLIP}} = \mathbb{E}\big[\min\big( \rho_t\,[[a|A_t]],\ \text{clip}(\rho_t, 1-\epsilon, 1+\epsilon)\,A_t \big)\big],\quad \rho_t = \frac{[[new|\pi_\theta(A_t\mid S_t)]]}{\pi_{\text{old}}(A_t\mid S_t)}",
               {"a": T("어드밴티지 추정치 (여기서는 δ)", "delta = target - v"), "new": T("정책 손실의 −log π 자리가 확률 비율 ρ로 바뀐다. 5장의 중요도 샘플링!", "loss_pi = -F.log(action_prob) * delta")}),
            eq("ddpg", "DDPG: 연속 행동", r"a = \mu_\theta(s),\qquad \nabla_\theta J = \mathbb{E}\big[\nabla_a Q_\phi(s,a)\,\nabla_\theta\mu_\theta(s)\big]", note="softmax로 확률을 내는 대신 행동 값 자체를 출력하는 결정적 정책입니다. 경험 재생과 목표 신경망은 DQN에서 가져왔습니다."),
            eq("rain", "레인보우", r"\text{Double} + \text{PER} + \text{Dueling} + \text{n-step} + \text{Categorical} + \text{Noisy} + \text{DQN}", note="8장 DQN의 개선 여섯 가지를 모두 합친 알고리즘입니다."),
        ],
        flow=flow([
            N("s", "start", "강화 학습 알고리즘"),
            N("m", "if", "환경 모델을 쓰는가?"),
            N("mb", "proc", "모델 기반\n알파제로 · DP"),
            N("v", "if", "무엇을 학습하는가?"),
            N("q", "proc", "가치 기반\nQ 러닝 → DQN → 레인보우"),
            N("p", "proc", "정책 기반\nREINFORCE"),
            N("ac", "proc", "둘 다: 행위자-비평자\nA2C · DDPG · PPO", "class PolicyNet(Model):", "class ValueNet(Model):"),
        ], "s>m; m>mb:예; m>v:아니오; v>q:가치; v>p:정책; v>ac:둘 다"),
        quiz=[quiz("PPO가 확률 비율을 자르는(clip) 이유는?", ["계산을 빠르게", "한 번의 갱신으로 정책이 너무 크게 변하는 것을 막으려고", "탐색을 늘리려고", "보상을 정규화하려고"], 1, "정책이 무너지면 나쁜 데이터만 모이는 악순환에 빠집니다."),
              quiz("DDPG가 DQN에서 빌려 온 것은?", ["softmax", "경험 재생과 목표 신경망", "ε-탐욕", "원-핫"], 1, "오프-정책 가치 학습의 안정화 기법입니다."),
              quiz("로봇 관절처럼 연속 행동에 DQN을 바로 쓰기 어려운 이유는?", ["보상이 없어서", "모든 행동에 대해 max를 구할 수 없어서", "상태가 연속이라서", "에피소드가 길어서"], 1, "DDPG는 정책 신경망이 argmax를 대신합니다.")],
        predict="지금 코드(행위자-비평자)를 A2C로 바꾸려면 어느 부분을 고쳐야 할까요?",
        ask=["내 업무 문제를 MDP로 공식화하는 걸 도와줘", "RLHF에서 PPO는 어떻게 쓰여?", "다음에 무엇을 공부하면 좋을까?"],
    ),
]
