/* ==========================================================
   장과 장 사이 (bridge.html) 런타임. deck.js보다 먼저 불러온다.
   - CODE : 비교에 쓰는 코드 발췌 (저장소의 파일에서 그대로. supp = 책에 없는 보충 코드)
   - FLOW : 흐름도 정의
   - CH   : "두 장 골라 비교하기"에 쓰는 장별 요약
   HTML에서는 data-code / data-flow / data-mark 로 불러 쓴다.
   ========================================================== */
(function () {
  'use strict';
  const R = String.raw;
  const NAMES = ['', '밴디트', 'MDP', '벨만', 'DP', 'MC', 'TD', '신경망', 'DQN', '정책 경사', '한 걸음 더'];

  /* ---------------- 코드 ---------------- */
  const CODE = {
    bandit: { file: 'ch01/bandit.py', text: R`
# 에이전트
def update(self, action, reward):
    self.ns[action] += 1
    self.Qs[action] += (reward - self.Qs[action]) / self.ns[action]

# 실행 루프
bandit = Bandit()
agent = Agent(epsilon)

for step in range(steps):
    action = agent.get_action()
    reward = bandit.play(action)
    agent.update(action, reward)` },

    bandit_loop: { file: 'ch01/bandit.py', text: R`
bandit = Bandit()
agent = Agent(epsilon)

for step in range(steps):
    action = agent.get_action()
    reward = bandit.play(action)
    agent.update(action, reward)` },

    mdp_loop: { file: 'ch05/mc_eval.py', text: R`
env = GridWorld()
agent = RandomAgent()

for episode in range(episodes):
    state = env.reset()
    agent.reset()

    while True:
        action = agent.get_action(state)
        next_state, reward, done = env.step(action)

        agent.add(state, action, reward)
        if done:
            agent.eval()
            break

        state = next_state` },

    tree: { file: '보충 코드 · 책에는 없음', supp: 1, text: R`
# 2장의 정의 그대로: 모든 미래를 펼쳐 평균
def v_tree(s0, T, gamma=0.9):
    v = 0
    for acts in product('LR', repeat=T):
        s, G = s0, 0
        for k, a in enumerate(acts):
            r, s = step(s, a)
            G += gamma**k * r
        v += 0.5**T * G
    return v

# 걸음 수 T   가지 수      v(L1)
#     4            16     -0.610
#     8           256     -1.174
#    16        65,536     -1.787   (참값 -2.25)` },

    solve: { file: '보충 코드 · 책에는 없음', supp: 1, text: R`
# 3장의 벨만 방정식: v = r + gamma * P v
gamma = 0.9
P = np.array([[0.5, 0.5],     # L1에서 L1, L2로
              [0.5, 0.5]])    # L2에서 L1, L2로
r = np.array([0.5*(-1) + 0.5*1,
              0.5*0 + 0.5*(-1)])

v = np.linalg.solve(np.eye(2) - gamma*P, r)

# v(L1) = -2.25,  v(L2) = -2.75` },

    dp: { file: 'ch04/dp.py (발췌)', text: R`
V = {'L1': 0.0, 'L2': 0.0}
new_V = V.copy()

while True:
    new_V['L1'] = 0.5 * (-1 + 0.9 * V['L1']) \
                + 0.5 * (1 + 0.9 * V['L2'])
    new_V['L2'] = 0.5 * (0 + 0.9 * V['L1']) \
                + 0.5 * (-1 + 0.9 * V['L2'])

    delta = abs(new_V['L1'] - V['L1'])
    delta = max(delta, abs(new_V['L2'] - V['L2']))
    V = new_V.copy()

    if delta < 0.0001:  # 임계값 = 0.0001
        break` },

    policy_eval: { file: 'ch04/policy_eval.py', text: R`
def eval_onestep(pi, V, env, gamma=0.9):
    for state in env.states():  # 각 상태에 접근
        if state == env.goal_state:
            V[state] = 0
            continue

        action_probs = pi[state]
        new_V = 0

        for action, action_prob in action_probs.items():
            next_state = env.next_state(state, action)
            r = env.reward(state, action, next_state)
            new_V += action_prob * (r + gamma * V[next_state])

        V[state] = new_V
    return V` },

    value_iter: { file: 'ch04/value_iter.py', text: R`
def value_iter_onestep(V, env, gamma):
    for state in env.states():
        if state == env.goal_state:
            V[state] = 0
            continue

        action_values = []
        for action in env.actions():
            next_state = env.next_state(state, action)
            r = env.reward(state, action, next_state)
            value = r + gamma * V[next_state]
            action_values.append(value)

        V[state] = max(action_values)  # 최댓값 추출
    return V` },

    mc_eval: { file: 'ch05/mc_eval.py', text: R`
# 에이전트
def eval(self):
    G = 0
    for data in reversed(self.memory):
        state, action, reward = data
        G = self.gamma * G + reward
        self.cnts[state] += 1
        self.V[state] += (G - self.V[state]) / self.cnts[state]

# 에피소드 루프
while True:
    action = agent.get_action(state)
    next_state, reward, done = env.step(action)

    agent.add(state, action, reward)
    if done:
        agent.eval()
        break
    state = next_state` },

    mc_control: { file: 'ch05/mc_control.py', text: R`
def update(self):
    G = 0
    for data in reversed(self.memory):
        state, action, reward = data
        G = self.gamma * G + reward
        key = (state, action)
        self.Q[key] += (G - self.Q[key]) * self.alpha
        self.pi[state] = greedy_probs(self.Q, state, self.epsilon)` },

    td_eval: { file: 'ch06/td_eval.py', text: R`
# 에이전트
def eval(self, state, reward, next_state, done):
    next_V = 0 if done else self.V[next_state]
    target = reward + self.gamma * next_V
    self.V[state] += (target - self.V[state]) * self.alpha

# 에피소드 루프
while True:
    action = agent.get_action(state)
    next_state, reward, done = env.step(action)

    agent.eval(state, reward, next_state, done)
    if done:
        break
    state = next_state` },

    q_simple: { file: 'ch06/q_learning_simple.py', text: R`
self.Q = defaultdict(lambda: 0)

def update(self, state, action, reward, next_state, done):
    if done:
        next_q_max = 0
    else:
        next_qs = [self.Q[next_state, a]
                   for a in range(self.action_size)]
        next_q_max = max(next_qs)

    target = reward + self.gamma * next_q_max

    self.Q[state, action] += \
        (target - self.Q[state, action]) * self.alpha` },

    q_nn: { file: 'ch07/q_learning_nn.py', text: R`
self.qnet = QNet()

def update(self, state, action, reward, next_state, done):
    if done:
        next_q = np.zeros(1)
    else:
        next_qs = self.qnet(next_state)
        next_q = next_qs.max(axis=1)
        next_q.unchain()

    target = self.gamma * next_q + reward
    qs = self.qnet(state)
    q = qs[:, action]
    loss = F.mean_squared_error(target, q)

    self.qnet.cleargrads()
    loss.backward()
    self.optimizer.update()` },

    dqn: { file: 'ch08/dqn.py', text: R`
def update(self, state, action, reward, next_state, done):
    self.replay_buffer.add(
        state, action, reward, next_state, done)
    if len(self.replay_buffer) < self.batch_size:
        return

    state, action, reward, next_state, done = \
        self.replay_buffer.get_batch()
    qs = self.qnet(state)
    q = qs[np.arange(self.batch_size), action]

    next_qs = self.qnet_target(next_state)
    next_q = next_qs.max(axis=1)
    next_q.unchain()
    target = reward + (1 - done) * self.gamma * next_q
    loss = F.mean_squared_error(q, target)
    ...  # 역전파와 갱신은 7장과 같다

def sync_qnet(self):  # 두 신경망 동기화
    self.qnet_target = copy.deepcopy(self.qnet)` },

    dqn_act: { file: 'ch08/dqn.py (발췌)', text: R`
def get_action(self, state):
    if np.random.rand() < self.epsilon:
        return np.random.choice(self.action_size)
    else:
        state = state[np.newaxis, :]
        qs = self.qnet(state)
        return qs.data.argmax()

def update(self, state, action, reward, next_state, done):
    self.replay_buffer.add(
        state, action, reward, next_state, done)
    ...
    next_qs = self.qnet_target(next_state)
    next_q = next_qs.max(axis=1)
    ...
    target = reward + (1 - done) * self.gamma * next_q
    loss = F.mean_squared_error(q, target)
    ...` },

    reinforce: { file: 'ch09/reinforce.py', text: R`
def get_action(self, state):
    state = state[np.newaxis, :]
    probs = self.pi(state)
    probs = probs[0]
    action = np.random.choice(len(probs), p=probs.data)
    return action, probs[action]

def update(self):
    self.pi.cleargrads()

    G, loss = 0, 0
    for reward, prob in reversed(self.memory):
        G = reward + self.gamma * G  # 수익 G 계산
        loss += -F.log(prob) * G     # 손실 함수 계산

    loss.backward()
    self.optimizer.update()
    self.memory = []` },

    ac: { file: 'ch09/actor_critic.py', text: R`
def update(self, state, action_prob, reward, next_state, done):
    state = state[np.newaxis, :]
    next_state = next_state[np.newaxis, :]

    target = reward + self.gamma * self.v(next_state) * (1 - done)
    target.unchain()
    v = self.v(state)
    loss_v = F.mean_squared_error(v, target)

    delta = target - v
    delta.unchain()
    loss_pi = -F.log(action_prob) * delta

    self.v.cleargrads()
    self.pi.cleargrads()
    loss_v.backward()
    loss_pi.backward()
    self.optimizer_v.update()
    self.optimizer_pi.update()` },

    ac_torch: { file: 'pytorch/actor_critic.py (발췌)', text: R`
def update(self, state, action_prob, reward,
           next_state, done):
    ...  # 비평자(self.v) 갱신은 생략
    target = reward + self.gamma * self.v(next_state) \
        * (1 - done)
    v = self.v(state)

    delta = target - v
    loss_pi = -torch.log(action_prob) * delta.item()

    self.optimizer_pi.zero_grad()
    loss_pi.backward()
    self.optimizer_pi.step()` },

    ppo: { file: '보충 코드 · 책에는 없음', supp: 1, text: R`
def update(self, states, actions, old_probs, adv):
    for _ in range(self.epochs):  # 여러 번
        probs = self.pi(states)
        probs = probs.gather(1, actions).squeeze(1)

        ratio = probs / old_probs
        clipped = torch.clamp(
            ratio, 1 - self.eps, 1 + self.eps)
        loss_pi = -torch.min(
            ratio * adv, clipped * adv).mean()

        self.optimizer_pi.zero_grad()
        loss_pi.backward()
        self.optimizer_pi.step()` }
  };

  /* ---------------- 흐름도 ----------------
     n: [id, 글, 옵션]   옵션 d=마름모, w=너비, h=높이
     e: [출발, 도착, 옵션]  생략하면 위에서 아래로 차례대로 잇는다. side=L|R 은 옆으로 돌아가는 화살표 */
  const FLOW = {
    bandit: {
      n: [['a', R`$\varepsilon$-탐욕으로 행동 $A$ 선택`], ['b', R`슬롯머신을 당겨 보상 $R$을 받는다`], ['c', R`$Q(A)$를 $R$ 쪽으로 조금 옮긴다`], ['d', '정한 횟수만큼?', { d: 1 }], ['e', '끝', { w: 110 }]],
      e: [['d', 'a', { side: 'L', label: '아니요' }]], yes: { d: '예' }
    },
    mdp: {
      n: [['a', R`상태 $S_t$를 본다`], ['b', R`정책 $\pi(a \mid S_t)$로 행동 $A_t$ 선택`], ['c', R`환경이 보상 $R_t$와 다음 상태 $S_{t+1}$을 준다`], ['d', '끝났나?', { d: 1 }], ['e', R`보상을 할인해 더한다: 수익 $G_0$`]],
      e: [['d', 'a', { side: 'L', label: R`아니요, $t{+}1$로` }]], yes: { d: '예' }
    },
    tree: {
      n: [['a', R`상태 $s$에서 출발`], ['b', '가능한 행동을 모두 펼친다'], ['c', '가능한 다음 상태를 모두 펼친다'], ['d', '미래가 끝났나?', { d: 1 }], ['e', R`모든 가지의 수익 $G$를 확률로 평균`]],
      e: [['d', 'b', { side: 'L', label: '아니요' }]], yes: { d: '예' }
    },
    bellman: {
      n: [['a', R`상태마다 식을 하나씩 세운다`], ['b', R`딱 한 걸음만 펼친다: $r + \gamma\,v_\pi(s')$`], ['c', R`$v_\pi(s')$는 미지수로 남겨 둔다`], ['d', '연립방정식을 한 번에 푼다'], ['e', R`정확한 $v_\pi$`, { w: 190 }]]
    },
    dp: {
      n: [['a', R`추정치 $V(s) \leftarrow 0$에서 시작`], ['b', R`모든 $s$에 대해 벨만 식의 오른쪽을 계산`], ['c', R`그 값으로 $V(s)$를 덮어쓴다`], ['d', '변화량 < 임계값?', { d: 1 }], ['e', R`$V \approx v_\pi$`, { w: 190 }]],
      e: [['d', 'b', { side: 'L', label: '아니요' }]], yes: { d: '예' }
    },
    dp_model: {
      n: [['a', R`상태 $s$를 하나 고른다 (차례로 모두)`], ['b', R`모델에 묻는다: 다음 상태 $s'$, 보상 $r$`], ['c', R`$V(s) \leftarrow \sum \pi\,p\,\{r + \gamma V(s')\}$`], ['d', '변화량 < 임계값?', { d: 1 }], ['e', R`$V \approx v_\pi$`, { w: 190 }]],
      e: [['d', 'a', { side: 'L', label: '아니요' }]], yes: { d: '예' }
    },
    value_iter: {
      n: [['a', R`추정치 $V(s) \leftarrow 0$에서 시작`], ['b', R`모델에 묻는다: 다음 상태 $s'$, 보상 $r$`], ['c', R`$V(s) \leftarrow \max_a \sum p\,\{r + \gamma V(s')\}$`], ['d', '변화량 < 임계값?', { d: 1 }], ['e', R`탐욕화로 최적 정책 $\mu_*$`, { w: 250 }]],
      e: [['d', 'b', { side: 'L', label: '아니요' }]], yes: { d: '예' }
    },
    mc: {
      n: [['s', '에피소드 시작', { w: 200 }], ['a', R`$\pi$에 따라 행동 $A_t$ 선택`], ['b', R`직접 해 본다: $R_t,\ S_{t+1}$`], ['c', R`$(S_t, A_t, R_t)$를 메모리에 저장`], ['d', '목표에 도달?', { d: 1 }], ['e', R`뒤에서부터 $G_t$를 구해 $V$ 갱신`]],
      e: [['d', 'a', { side: 'L', label: '아니요' }], ['e', 's', { side: 'R', label: '다음 판' }]], yes: { d: '예' }
    },
    mc_control: {
      n: [['s', '에피소드 시작', { w: 200 }], ['a', R`$\varepsilon$-탐욕 정책으로 $A_t$ 선택`], ['b', R`직접 해 본다: $R_t,\ S_{t+1}$`], ['c', R`$(S_t, A_t, R_t)$를 메모리에 저장`], ['d', '목표에 도달?', { d: 1 }], ['e', R`뒤에서부터 $G_t$를 구해 $Q$와 $\pi$ 갱신`]],
      e: [['d', 'a', { side: 'L', label: '아니요' }], ['e', 's', { side: 'R', label: '다음 판' }]], yes: { d: '예' }
    },
    td: {
      n: [['s', '에피소드 시작', { w: 200 }], ['a', R`$\pi$에 따라 행동 $A_t$ 선택`], ['b', R`직접 해 본다: $R_t,\ S_{t+1}$`], ['c', R`바로 $V(S_t)$를 $R_t + \gamma V(S_{t+1})$ 쪽으로`, { w: 350 }], ['d', '목표에 도달?', { d: 1 }]],
      e: [['d', 'a', { side: 'L', label: '아니요' }], ['d', 's', { side: 'R', label: '예, 다음 판' }]]
    },
    q_table: {
      n: [['a', R`상태 $S$ (좌표)`, { w: 200 }], ['b', R`표에서 $Q[S, a]$를 읽어 $\varepsilon$-탐욕`], ['c', R`직접 해 본다: $R,\ S'$`], ['t', R`목표 $T = R + \gamma \max_a Q[S', a]$`], ['u', R`표의 한 칸 $Q[S, A]$를 $T$ 쪽으로`], ['d', '끝났나?', { d: 1 }]],
      e: [['d', 'a', { side: 'L', label: '아니요' }], ['d', 'a', { side: 'R', label: '예, 다음 판' }]]
    },
    q_nn: {
      n: [['a', R`상태 $S$ → 원-핫 벡터`, { w: 240 }], ['b', R`신경망 $Q_\theta(S, \cdot)$를 계산해 $\varepsilon$-탐욕`, { w: 350 }], ['c', R`직접 해 본다: $R,\ S'$`], ['t', R`목표 $T = R + \gamma \max_a Q_\theta(S', a)$`], ['u', R`손실 $(T - Q_\theta(S,A))^2$ → 역전파로 $\theta$ 갱신`, { w: 370 }], ['d', '끝났나?', { d: 1 }]],
      e: [['d', 'a', { side: 'L', label: '아니요' }], ['d', 'a', { side: 'R', label: '예, 다음 판' }]]
    },
    q_nn2: {
      n: [['a', R`$\varepsilon$-탐욕으로 행동하고 $R, S'$를 얻는다`], ['b', '방금 얻은 경험 1개'], ['t', R`목표 $T = R + \gamma \max_a Q_\theta(S', a)$`], ['u', R`손실 → 역전파로 $\theta$ 갱신`], ['d', '에피소드 끝?', { d: 1 }]],
      e: [['d', 'a', { side: 'L', label: '아니요' }], ['d', 'a', { side: 'R', label: '예, 다음 판' }]]
    },
    dqn: {
      n: [['a', R`$\varepsilon$-탐욕으로 행동하고 $R, S'$를 얻는다`], ['s', '버퍼에 저장한 뒤, 무작위로 32개를 꺼낸다'], ['t', R`목표 $T = R + \gamma \max_a Q_{\theta^-}(S', a)$`], ['u', R`손실(32개 평균) → 역전파로 $\theta$ 갱신`], ['d', '에피소드 끝?', { d: 1 }], ['y', R`20 에피소드마다 $\theta^- \leftarrow \theta$`]],
      e: [['d', 'a', { side: 'L', label: '아니요' }], ['y', 'a', { side: 'R', label: '다음 판' }]], yes: { d: '예' }
    },
    dqn_act: {
      n: [['a', R`상태 $S$ → 행동별 값 $Q_\theta(S, a)$`], ['b', R`$\varepsilon$-탐욕: 대부분 $\arg\max_a Q_\theta$`], ['c', R`직접 해 보고 버퍼에 저장`], ['t', R`버퍼에서 32개를 뽑아 목표 $T$ 계산`], ['u', R`손실 $(T - Q_\theta)^2$을 <b>줄인다</b>`], ['d', '에피소드 끝?', { d: 1 }]],
      e: [['d', 'a', { side: 'L', label: '아니요' }], ['d', 'a', { side: 'R', label: '예, 다음 판' }]]
    },
    reinforce: {
      n: [['a', R`상태 $S$ → 행동 확률 $\pi_\theta(a \mid S)$`], ['b', R`그 확률대로 $A$를 뽑는다`], ['c', R`직접 해 보고 보상과 확률을 기억`], ['d', '에피소드 끝?', { d: 1 }], ['t', R`뒤에서부터 수익 $G_t$ 계산`], ['u', R`$\sum_t G_t \log \pi_\theta(A_t \mid S_t)$를 <b>키운다</b>`]],
      e: [['d', 'a', { side: 'L', label: '아니요' }], ['u', 'a', { side: 'R', label: '다음 판' }]], yes: { d: '예' }
    },
    ac: {
      n: [['a', R`$\pi_\theta$로 행동하고 $R, S'$를 얻는다`], ['b', R`TD 오차 $\delta = R + \gamma V_w(S') - V_w(S)$`, { w: 350 }], ['c', R`행위자 손실 $-\,\delta \log \pi_\theta(A \mid S)$`], ['u', R`행위자 $\theta$와 비평자 $w$를 갱신`], ['x', '이 경험은 버린다']],
      e: [['x', 'a', { side: 'L', label: '매 걸음' }]]
    },
    ppo: {
      n: [['o', R`지금 정책을 기억: $\pi_{\theta_{\text{old}}} \leftarrow \pi_\theta$`], ['a', R`여러 환경에서 경험을 모은다`], ['b', R`어드밴티지 $\hat{A}_t$ 계산`], ['c', R`비율 $r_t(\theta)$를 $1 \pm \epsilon$으로 잘라 손실 계산`, { w: 360 }], ['u', R`행위자 $\theta$와 비평자 $w$를 갱신`], ['d', '정한 횟수만큼?', { d: 1 }]],
      e: [['d', 'c', { side: 'L', label: '아니요' }], ['d', 'o', { side: 'R', label: '예, 새로 모으기' }]]
    }
  };

  /* ---------------- 장별 요약 (두 장 비교 도구) ---------------- */
  const ROWS = ['푸는 문제', '상태', '환경 모델', '구하는 것', '목표값의 재료', '갱신 시점', '탐색', '담는 그릇'];
  const CH = {
    1: { t: '밴디트 문제', v: ['가장 좋은 슬롯머신 찾기', '없음', '모른다', R`행동의 가치 $Q(a)$`, R`받은 보상 $R$`, '한 번 당길 때마다', R`$\varepsilon$-탐욕`, '배열 (행동마다 한 칸)'],
      eq: [['행동 가치', R`q(a) = \mathbb{E}[R \mid A = a]`], ['갱신식', R`Q_n = Q_{n-1} + \frac{1}{n}\,(R_n - Q_{n-1})`]], code: 'bandit', flow: 'bandit', say: '보상을 평균 내어 어떤 행동이 좋은지 알아낸다.' },
    2: { t: '마르코프 결정 과정', v: ['좋은 정책이 무엇인지 정의하기', '있음', '안다고 가정', R`정책의 가치 $v_\pi(s)$`, R`수익 $G$ (할인된 보상의 합)`, '갱신 없음 (정의)', '다루지 않음', '손으로 계산'],
      eq: [['수익', R`G_t = R_t + \gamma R_{t+1} + \gamma^2 R_{t+2} + \cdots`], ['상태 가치', R`v_\pi(s) = \mathbb{E}_\pi[\,G_t \mid S_t = s\,]`]], code: 'tree', flow: 'mdp', say: '행동이 상태를 바꾸는 세계에서 "좋은 정책"을 수로 정의한다.' },
    3: { t: '벨만 방정식', v: ['끝없는 계산을 유한한 식으로 바꾸기', '있음', '안다고 가정', R`$v_\pi,\ q_\pi,\ v_*,\ q_*$`, R`한 걸음 보상 + 다음 상태의 가치`, '갱신 없음 (방정식)', '다루지 않음', '연립방정식의 미지수'],
      eq: [['벨만 방정식', R`v_\pi(s) = \sum_{a,s'} \pi(a|s)\,p(s'|s,a)\,\{ r + \gamma v_\pi(s') \}`], ['벨만 최적 방정식', R`q_*(s,a) = \sum_{s'} p(s'|s,a)\,\{ r + \gamma \max_{a'} q_*(s',a') \}`]], code: 'solve', flow: 'bellman', say: '지금의 가치를 한 걸음 뒤의 가치로 쓴다.' },
    4: { t: '동적 프로그래밍', v: ['모델을 알 때 최적 정책 구하기', '있음', '필요하다', R`상태 가치 $V(s)$`, R`모델로 계산한 $r + \gamma V(s')$`, '모든 상태를 훑을 때마다', '필요 없음', '딕셔너리 (상태마다 한 칸)'],
      eq: [['정책 평가', R`V_{k+1}(s) = \sum_{a,s'} \pi(a|s)\,p(s'|s,a)\,\{ r + \gamma V_k(s') \}`], ['가치 반복법', R`V_{k+1}(s) = \max_a \sum_{s'} p(s'|s,a)\,\{ r + \gamma V_k(s') \}`]], code: 'value_iter', flow: 'value_iter', say: '벨만 방정식을 반복 갱신으로 푼다.' },
    5: { t: '몬테카를로법', v: ['모델 없이 최적 정책 찾기', '있음', '필요 없다', R`$V(s)$, 제어에는 $Q(s,a)$`, R`실제로 받은 수익 $G_t$`, '에피소드가 끝난 뒤', R`$\varepsilon$-탐욕`, '딕셔너리 (상태·행동마다 한 칸)'],
      eq: [['수익을 뒤에서부터', R`G_t = R_t + \gamma\,G_{t+1}`], ['갱신식', R`Q(S_t,A_t) \leftarrow Q(S_t,A_t) + \alpha\{ G_t - Q(S_t,A_t) \}`]], code: 'mc_control', flow: 'mc_control', say: '끝까지 해 보고, 받은 수익으로 평균을 낸다.' },
    6: { t: 'TD법', v: ['끝을 기다리지 않고 배우기', '있음', '필요 없다', R`$Q(s,a)$`, R`$R + \gamma \max_a Q(S', a)$`, '한 걸음마다', R`$\varepsilon$-탐욕`, '딕셔너리 (상태·행동마다 한 칸)'],
      eq: [['SARSA의 목표', R`T = R_t + \gamma\,Q(S_{t+1}, A_{t+1})`], ['Q 러닝', R`Q(S,A) \leftarrow Q(S,A) + \alpha\{ R + \gamma \max_a Q(S',a) - Q(S,A) \}`]], code: 'q_simple', flow: 'q_table', say: '한 걸음 가 보고, 다음 상태의 추정치로 지금을 고친다.' },
    7: { t: '신경망과 Q 러닝', v: ['표에 담지 못할 만큼 큰 문제로 가기', '있음 (원-핫 벡터)', '필요 없다', R`$Q_\theta(s, a)$`, R`$R + \gamma \max_a Q_\theta(S', a)$`, '한 걸음마다 (경험 1개)', R`$\varepsilon$-탐욕`, '신경망 1개'],
      eq: [['목표', R`T = R + \gamma \max_a Q_\theta(S', a)`], ['손실', R`L(\theta) = \big(T - Q_\theta(S, A)\big)^2`]], code: 'q_nn', flow: 'q_nn', say: '표 대신 신경망이 Q 함수를 흉내 낸다.' },
    8: { t: 'DQN', v: ['신경망 Q 러닝을 안정시키기', '있음 (연속값, 게임 화면)', '필요 없다', R`$Q_\theta(s, a)$`, R`$R + \gamma \max_a Q_{\theta^-}(S', a)$`, '한 걸음마다 (미니배치 32개)', R`$\varepsilon$-탐욕`, '신경망 2개 (원본, 목표)'],
      eq: [['목표', R`T = R + \gamma \max_a Q_{\theta^-}(S', a)`], ['손실 (미니배치 B의 평균)', R`L(\theta) = \frac{1}{|B|}\sum_{i \in B} \big(T_i - Q_\theta(S_i, A_i)\big)^2`]], code: 'dqn', flow: 'dqn', say: '경험을 섞어 쓰고, 목표를 잠시 고정한다.' },
    9: { t: '정책 경사법', v: ['정책을 직접 배우기', '있음', '필요 없다', R`정책 $\pi_\theta(a \mid s)$ (+ 가치 $V_w$)`, R`$G_t$ 또는 $R + \gamma V_w(S')$`, 'REINFORCE는 끝난 뒤, 행위자-비평자는 매 걸음', '확률적 정책 자체', '정책 신경망 (+ 가치 신경망)'],
      eq: [['REINFORCE', R`\nabla_\theta J = \mathbb{E}\big[ \sum_t G_t\, \nabla_\theta \log \pi_\theta(A_t|S_t) \big]`], ['행위자-비평자', R`\nabla_\theta J \approx \sum_t \big(R_t + \gamma V_w(S_{t+1}) - V_w(S_t)\big) \nabla_\theta \log \pi_\theta(A_t|S_t)`]], code: 'ac', flow: 'ac', say: '좋은 결과를 낸 행동의 확률을 높인다.' },
    10: { t: '한 걸음 더 (PPO 기준)', v: ['더 안정적으로, 적은 경험으로', '있음', '대부분 필요 없다 (알파제로는 사용)', R`정책 $\pi_\theta(a \mid s)$ + 가치 $V_w$`, R`어드밴티지 $\hat{A}_t$`, '모은 경험으로 여러 번', '확률적 정책 자체', '정책 신경망 + 가치 신경망'],
      eq: [['확률의 비율', R`r_t(\theta) = \frac{\pi_\theta(A_t|S_t)}{\pi_{\theta_{\text{old}}}(A_t|S_t)}`], ['PPO의 목적 함수', R`L(\theta) = \mathbb{E}\big[\min\big(r_t \hat{A}_t,\ \operatorname{clip}(r_t, 1{-}\epsilon, 1{+}\epsilon)\,\hat{A}_t\big)\big]`]], code: 'ppo', flow: 'ppo', say: '정책이 한 번에 너무 많이 변하지 않게 막는다.' }
  };
  const STEP = ['', '', '상태와 수익', '한 걸음짜리 식', '반복 갱신', '모델 없이 경험으로', '한 걸음마다 갱신', '신경망으로 근사', '버퍼와 목표 신경망', '정책을 직접 학습', '갱신 폭 제한'];

  /* ---------------- 그리기: 코드 ---------------- */
  const SIGN = { del: '−', add: '+', chg: '~' };
  function parseMark(s) {           // "del:3-5:1 add:8" → { 3:{k:'del',n:'1'}, ... } (번호는 범위의 첫 줄에만)
    const m = {};
    (s || '').trim().split(/\s+/).filter(Boolean).forEach(tok => {
      const [k, rng, n] = tok.split(':'), [a, b] = rng.split('-').map(Number);
      for (let i = a; i <= (b || a); i++) m[i] = { k, n: i === a ? n : '' };
    });
    return m;
  }
  function drawCode(pre) {
    const c = CODE[pre.dataset.code], m = parseMark(pre.dataset.mark);
    pre.classList.add('dc'); pre.dataset.file = c.file; if (c.supp) pre.dataset.supp = '1';
    const html = window.hljs.highlight(c.text.replace(/^\n/, ''), { language: 'python' }).value.split('\n');
    let open = [];                    // 여러 줄에 걸친 색칠 태그는 줄마다 닫고 다시 연다
    html.forEach((l, i) => {
      const head = open.join('');
      (l.match(/<span[^>]*>|<\/span>/g) || []).forEach(t => { if (t[1] === '/') open.pop(); else open.push(t); });
      html[i] = head + l + '</span>'.repeat(open.length);
    });
    pre.innerHTML = html.map((l, i) => {
      const x = m[i + 1];
      return '<span class="ln ' + (x ? x.k : '') + '">' + (x ? '<i class="sg">' + SIGN[x.k] + '</i>' : '') + (l || ' ') + (x && x.n ? '<b class="nb">' + x.n + '</b>' : '') + '</span>';
    }).join('');
    const s = pre.closest('.slide[data-t]');          // 긴 코드는 설명이 들어갈 자리를 남기도록 글자를 줄인다
    if (s) pre.style.fontSize = Math.min(15, (s.querySelector('.cnote1') ? 334 : 364) / html.length / 1.43).toFixed(1) + 'px';
  }

  /* ---------------- 그리기: 흐름도 ---------------- */
  const FILL = { same: ['#FFFBF5', '#D9B88E'], chg: ['#FFEBC7', '#D99A2B'], add: ['#DFF1E6', '#4F9470'], del: ['#FBE4DF', '#C9574A'] };
  const KOR = { chg: '변경', add: '추가', del: '제거' };
  let uid = 0;
  function drawFlow(el) {
    const f = FLOW[el.dataset.flow], W = 550, H = +(el.dataset.h || 420), id = 'ar' + (uid++);
    const mark = {}; (el.dataset.mark || '').split(/\s+/).filter(Boolean).forEach(t => { const [n, k] = t.split(':'); mark[n] = k; });
    const N = {}, top = 24, step = (H - top - 26) / (f.n.length - 1);
    f.n.forEach(([k, text, o], i) => { o = o || {}; N[k] = { text, d: o.d, x: 275, y: top + i * step, w: o.w || (o.d ? 250 : 330), h: o.h || (o.d ? 54 : 42), m: mark[k] || 'same' }; });
    let svg = '', lab = '';
    const line = p => { svg += '<path d="' + p + '" fill="none" stroke="#A98A6A" stroke-width="2" stroke-linejoin="round" marker-end="url(#' + id + ')"/>'; };
    const back = new Set((f.e || []).map(e => e[0] + e[1]));
    f.n.forEach(([k], i) => {          // 위 → 아래
      const nx = f.n[i + 1]; if (!nx || back.has(k + nx[0])) return;
      const a = N[k], b = N[nx[0]], y1 = a.y + a.h / 2, y2 = b.y - b.h / 2;
      line('M' + a.x + ' ' + y1 + 'V' + (y2 - 2));
      if (f.yes && f.yes[k]) lab += '<span class="lb" style="left:' + (a.x + 12) + 'px;top:' + ((y1 + y2) / 2 - 11) + 'px">' + f.yes[k] + '</span>';
    });
    (f.e || []).forEach(([p, q, o]) => {
      const a = N[p], b = N[q], s = o.side === 'L' ? -1 : 1, lane = o.side === 'L' ? 22 : W - 22;
      line('M' + (a.x + s * a.w / 2) + ' ' + a.y + 'H' + lane + 'V' + b.y + 'H' + (b.x + s * (b.w / 2 + 3)));
      lab += '<span class="lb" style="top:' + (a.y + 4) + 'px;' + (s < 0 ? 'left:' + (lane + 6) : 'right:' + (W - lane + 6)) + 'px">' + o.label + '</span>';
    });
    let nodes = '';
    Object.values(N).forEach(n => {
      const [bg, bd] = FILL[n.m], sw = n.m === 'same' ? 1.6 : 2.4, dash = n.m === 'del' ? ' stroke-dasharray="7 4"' : '';
      svg += n.d
        ? '<polygon points="' + [[n.x - n.w / 2, n.y], [n.x, n.y - n.h / 2], [n.x + n.w / 2, n.y], [n.x, n.y + n.h / 2]].map(p => p.join(',')).join(' ') + '" fill="' + bg + '" stroke="' + bd + '" stroke-width="' + sw + '"' + dash + '/>'
        : '<rect x="' + (n.x - n.w / 2) + '" y="' + (n.y - n.h / 2) + '" width="' + n.w + '" height="' + n.h + '" rx="13" fill="' + bg + '" stroke="' + bd + '" stroke-width="' + sw + '"' + dash + '/>';
      nodes += '<div class="nd' + (n.d ? ' dia' : '') + '" style="left:' + (n.x - n.w / 2) + 'px;top:' + (n.y - n.h / 2) + 'px;width:' + n.w + 'px;height:' + n.h + 'px"><span>' + n.text + '</span>' + (KOR[n.m] ? '<b class="tag4 mk ' + n.m + '">' + KOR[n.m] + '</b>' : '') + '</div>';
    });
    el.classList.add('fc'); el.style.width = W + 'px'; el.style.height = H + 'px';
    el.innerHTML = '<svg width="' + W + '" height="' + H + '" aria-hidden="true"><defs><marker id="' + id + '" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#A98A6A"/></marker></defs>' + svg + '</svg>' + nodes + lab;
  }

  /* ---------------- 지도, 퀴즈, 이름 붙은 링크 ---------------- */
  const slides = Array.from(document.querySelectorAll('.deck > section.slide'));
  const anchor = name => slides.findIndex(s => s.dataset.anchor === name) + 1;   // 없으면 0
  function strip(slide) {
    const k = +slide.dataset.t, nav = document.createElement('nav');
    nav.className = 'strip'; nav.setAttribute('aria-label', '지금 위치: ' + k + '장에서 ' + (k + 1) + '장으로');
    let h = '';
    for (let n = 1; n <= 10; n++) {
      const cls = n < k ? 'done' : n === k ? 'from' : n === k + 1 ? 'to' : '';
      if (n > 1) h += '<i class="' + (n === k + 1 ? 'jump' : n <= k ? 'done' : '') + '"></i>';
      h += '<a class="' + cls + '" href="#' + anchor('t' + Math.min(n, 9)) + '" title="' + n + '장 ' + NAMES[n] + '">' + (cls === 'from' || cls === 'to' ? n + ' ' + NAMES[n] : n) + '</a>';
    }
    nav.innerHTML = h; slide.insertBefore(nav, slide.firstChild);
  }
  function namedHash() {            // bridge.html#t5 처럼 이름으로 들어오면 슬라이드 번호로 바꾼다
    const n = anchor(decodeURIComponent(location.hash.slice(1)));
    if (n) { history.replaceState(null, '', '#' + n); return true; }
    return false;
  }
  function quiz(q) {
    const ans = q.querySelector('.ans');
    q.querySelectorAll('.opt').forEach(b => b.addEventListener('click', () => {
      if ('ok' in b.dataset) ans.classList.add('visible'); else b.classList.add('wrong');
    }));
  }

  /* ---------------- 두 장 골라 비교하기 ---------------- */
  const tex = el => window.renderMathInElement(el, { delimiters: [{ left: '$$', right: '$$', display: true }, { left: '$', right: '$', display: false }], throwOnError: false });
  const fit = el => { let fs = parseFloat(getComputedStyle(el).fontSize); while (el.scrollWidth > el.clientWidth + 1 && fs > 10) { fs -= .5; el.style.fontSize = fs + 'px'; } };
  const Demos = window.Demos = window.Demos || {};
  Demos.compare = function (el) {
    const st = { a: 4, b: 8, tab: 'concept' };
    const opts = Array.from({ length: 10 }, (_, i) => '<option value="' + (i + 1) + '">' + (i + 1) + '장 ' + CH[i + 1].t + '</option>').join('');
    el.classList.add('cx');
    el.innerHTML = '<div class="controls"><label>왼쪽 <select data-s="a">' + opts + '</select></label><label>오른쪽 <select data-s="b">' + opts + '</select></label><button class="btn" data-swap>⇄ 바꾸기</button>' +
      '<div class="tabs">' + [['concept', '개념'], ['eq', '수식'], ['code', '코드'], ['flow', '흐름도']].map(([k, n]) => '<button class="btn" data-tab="' + k + '">' + n + '</button>').join('') + '</div></div><div class="path"></div><div class="body"></div>';
    const path = el.querySelector('.path'), body = el.querySelector('.body');
    const head = (n, c) => '<div class="colhead"><span class="chapchip ' + c + '">' + n + '장</span>' + CH[n].t + '</div>';
    function draw() {
      const A = CH[st.a], B = CH[st.b], lo = Math.min(st.a, st.b), hi = Math.max(st.a, st.b);
      el.querySelectorAll('select').forEach(s => { s.value = st[s.dataset.s]; });
      el.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tab === st.tab)));
      let p = lo === hi ? '서로 다른 두 장을 골라 보세요.' : '<b>' + lo + '장에서 ' + hi + '장까지 새로 생긴 것</b> &nbsp;';
      for (let n = lo + 1; n <= hi; n++) p += '<span class="pill">' + n + '장 ' + STEP[n] + '</span>';
      path.innerHTML = p;
      body.classList.toggle('two', st.tab !== 'concept');
      if (st.tab === 'concept') {
        body.innerHTML = '<table class="tbl cmp"><tr><th style="width:150px">관점</th><th><span class="chapchip a">' + st.a + '장</span>' + A.t + '</th><th><span class="chapchip b">' + st.b + '장</span>' + B.t + '</th><th style="width:84px">비교</th></tr>' +
          ROWS.map((r, i) => { const same = A.v[i] === B.v[i]; return '<tr class="' + (same ? 'same' : '') + '"><td>' + r + '</td><td>' + A.v[i] + '</td><td>' + B.v[i] + '</td><td><span class="tag4 ' + (same ? 'same">같음' : 'chg">다름') + '</span></td></tr>'; }).join('') + '</table>';
      } else if (st.tab === 'eq') {
        const col = (n, c) => '<div>' + head(n, c) + CH[n].eq.map(([t, e]) => '<div class="eq"><span class="tag ' + (c === 'a' ? 'ta' : 'tb') + '">' + t + '</span>$\\displaystyle ' + e + '$</div>').join('') + '<p class="say">' + CH[n].say + '</p></div>';
        body.innerHTML = col(st.a, 'a') + col(st.b, 'b');
      } else if (st.tab === 'code') {
        body.innerHTML = [[st.a, 'a'], [st.b, 'b']].map(([n, c]) => '<div>' + head(n, c) + '<pre data-code="' + CH[n].code + '"></pre></div>').join('');
        body.querySelectorAll('pre').forEach(drawCode);
      } else {
        body.innerHTML = [[st.a, 'a'], [st.b, 'b']].map(([n, c]) => '<div>' + head(n, c) + '<div data-h="352" data-flow="' + CH[n].flow + '"></div></div>').join('');
        body.querySelectorAll('[data-flow]').forEach(drawFlow);
      }
      tex(body); body.querySelectorAll('.eq, pre').forEach(fit);
      const low = body.offsetTop + body.clientHeight;       // 긴 코드는 상자 안에 들어올 때까지 줄인다
      body.querySelectorAll('pre').forEach(p => { let fs = parseFloat(getComputedStyle(p).fontSize); while (p.offsetTop + p.offsetHeight > low && fs > 10) { fs -= .25; p.style.fontSize = fs + 'px'; } });
    }
    el.addEventListener('change', e => { if (e.target.dataset.s) { st[e.target.dataset.s] = +e.target.value; draw(); } });
    el.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.tab) st.tab = b.dataset.tab; else [st.a, st.b] = [st.b, st.a];
      draw();
    });
    draw();
    return { set(a, b, tab) { Object.assign(st, { a, b, tab }); draw(); } };
  };

  /* ---------------- 시작 (deck.js가 수식을 그리기 전에) ---------------- */
  document.querySelectorAll('.deck pre[data-code]').forEach(drawCode);
  document.querySelectorAll('.deck [data-flow]').forEach(drawFlow);
  document.querySelectorAll('.quiz').forEach(quiz);
  slides.forEach(s => { if (s.dataset.t) strip(s); });
  document.querySelectorAll('a[data-to]').forEach(a => { a.href = '#' + anchor(a.dataset.to); });
  namedHash();
  window.addEventListener('hashchange', () => { if (namedHash()) window.dispatchEvent(new Event('hashchange')); });
  window.Bridge = { CODE, FLOW, CH };
})();
