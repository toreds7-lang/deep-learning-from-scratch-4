/* 수식 데이터: 지도, 장별 슬라이드, 상세 보기가 모두 이 목록을 씁니다.
   n: 책의 식 번호 (x로 시작하면 책에 번호가 없는 식)   f: 종류   k: 1이면 핵심 식
   s: 강의 슬라이드 "장:슬라이드 번호"   u: 바탕이 되는 식
   tall: 한 열 슬라이드에서 칸 높이의 배율(선택)   t: 수식   full: 상세 보기에 쓰는 유도 과정(선택)   name / d: 이름 / 한 줄 설명 */
window.EQ = (function () {
  'use strict';
  const r = String.raw;
  const macros = {
    '\\E': '\\mathbb{E}', '\\am': '\\operatorname*{argmax}',
    '\\bk': '\\{r(s,a,s\')+\\gamma\\,#1\\}', '\\p': 'p(s\'\\mid s,a)',
    '\\Et': '\\mathbb{E}_{\\tau\\sim\\pi_\\theta}', '\\gl': '\\nabla_\\theta\\log\\pi_\\theta(A_t\\mid S_t)'
  };
  const fam = {
    def:  { name: '정의 · 항등식' },
    upd:  { name: '갱신식' },
    bell: { name: '벨만 방정식' },
    opt:  { name: '벨만 최적 방정식' },
    pol:  { name: '정책 고르기' },
    grad: { name: '손실 · 경사' }
  };
  const list = [
  /* ---------------- 1장 ---------------- */
  { n:'x1a', p:'1', f:'def', s:'1:10', u:[], t:r`q(a)=\E[R\mid A=a]`, name:'행동 가치', d:'행동 a를 했을 때 받을 보상의 기댓값' },
  { n:'1.1', p:'1', f:'def', k:1, s:'1:12', u:['x1a'], t:r`Q_n=\frac{R_1+R_2+\cdots+R_n}{n}`, name:'표본 평균', d:'실제로 받은 보상 n개의 평균으로 가치를 추정' },
  { n:'1.2', p:'1', f:'def', s:'1:13', u:['1.1'], t:r`R_1+R_2+\cdots+R_{n-1}=(n-1)\,Q_{n-1}`, name:'이전 합 되살리기', d:'이전 평균만 알면 이전 보상의 합을 안다' },
  { n:'1.3', p:'1', f:'def', s:'1:13', u:['1.1'], t:r`Q_n=\frac{1}{n}(R_1+\cdots+R_{n-1}+R_n)`, name:'마지막 보상 떼어 내기', d:'앞의 n−1개와 새 보상 하나로 나눈다' },
  { n:'1.4', p:'1', f:'upd', s:'1:13', u:['1.2','1.3'], t:r`Q_n=\Big(1-\frac1n\Big)Q_{n-1}+\frac1n R_n`, name:'증분식 (가중합 꼴)', d:'이전 평균과 새 보상의 가중합',
    full:r`\begin{aligned}Q_n&=\frac1n(\underbrace{R_1+\cdots+R_{n-1}}_{(n-1)Q_{n-1}}+R_n)\\&=\frac1n\{(n-1)Q_{n-1}+R_n\}\\&=\Big(1-\frac1n\Big)Q_{n-1}+\frac1nR_n\end{aligned}` },
  { n:'1.5', p:'1', f:'upd', k:1, s:'1:13', u:['1.4'], t:r`Q_n=Q_{n-1}+\frac1n(R_n-Q_{n-1})`, name:'증분식', d:'새 값 = 이전 값 + 비율 × (목표 − 이전 값)' },
  { n:'1.6', p:'1', f:'upd', k:1, s:'1:26', u:['1.5'], t:r`Q_n=Q_{n-1}+\alpha(R_n-Q_{n-1})`, name:'고정값 α 갱신', d:'1/n을 α로 바꿔 비정상 문제에 대응' },
  { n:'1.7', p:'1', f:'upd', s:'1:26', u:['1.6'], t:r`Q_n=\alpha R_n+(1-\alpha)Q_{n-1}`, name:'α 갱신의 가중합 꼴', d:'식 1.6을 정리한 형태',
    full:r`\begin{aligned}Q_n&=Q_{n-1}+\alpha(R_n-Q_{n-1})\\&=\alpha R_n+Q_{n-1}-\alpha Q_{n-1}\\&=\alpha R_n+(1-\alpha)Q_{n-1}\end{aligned}` },
  { n:'1.8', p:'1', f:'upd', s:'1:26', u:['1.7'], t:r`Q_{n-1}=\alpha R_{n-1}+(1-\alpha)Q_{n-2}`, name:'한 단계 앞의 식', d:'식 1.7에서 n을 n−1로 바꾼 것' },
  { n:'1.9', p:'1', f:'upd', s:'1:26', u:['1.7','1.8'], t:r`Q_n=\alpha R_n+\alpha(1-\alpha)R_{n-1}+(1-\alpha)^2Q_{n-2}`, name:'한 번 대입', d:'식 1.7에 식 1.8을 대입',
    full:r`\begin{aligned}Q_n&=\alpha R_n+(1-\alpha)Q_{n-1}\\&=\alpha R_n+(1-\alpha)\{\alpha R_{n-1}+(1-\alpha)Q_{n-2}\}\\&=\alpha R_n+\alpha(1-\alpha)R_{n-1}+(1-\alpha)^2Q_{n-2}\end{aligned}` },
  { n:'1.10', p:'1', f:'upd', s:'1:26', u:['1.9'], t:r`Q_n=\alpha R_n+\alpha(1-\alpha)R_{n-1}+\cdots+\alpha(1-\alpha)^{n-1}R_1+(1-\alpha)^nQ_0`, name:'지수 이동 평균', d:'오래된 보상일수록 가중치가 지수적으로 감소' },
  /* ---------------- 2장 ---------------- */
  { n:'x2a', p:'2', f:'def', s:'2:8', u:[], t:r`s'=f(s,a),\qquad p(s'\mid s,a)`, name:'상태 전이', d:'결정적이면 함수 f, 확률적이면 확률 p' },
  { n:'x2b', p:'2', f:'def', s:'2:11', u:[], t:r`a=\mu(s),\qquad \pi(a\mid s)`, name:'정책', d:'결정적이면 μ, 확률적이면 π' },
  { n:'2.1', p:'2', f:'def', k:1, s:'2:15', u:[], t:r`G_t=R_t+\gamma R_{t+1}+\gamma^2R_{t+2}+\cdots`, name:'수익', d:'할인율 γ를 적용한 미래 보상의 합' },
  { n:'2.2', p:'2', f:'def', s:'2:17', u:['2.1','x2a','x2b'], t:r`v_\pi(s)=\E[G_t\mid S_t=s,\pi]`, name:'상태 가치 함수', d:'상태 s에서 정책 π를 따를 때 수익의 기댓값' },
  { n:'2.3', p:'2', f:'def', k:1, s:'2:17', u:['2.2'], t:r`v_\pi(s)=\E_\pi[G_t\mid S_t=s]`, name:'상태 가치 함수 (줄인 표기)', d:'정책 π를 𝔼의 아래 첨자로 옮긴 같은 식' },
  /* ---------------- 3장 앞 ---------------- */
  { n:'3.1', p:'3a', f:'def', s:'3:6', u:['2.1'], t:r`G_t=R_t+\gamma R_{t+1}+\gamma^2R_{t+2}+\cdots`, name:'수익 (다시 보기)', d:'식 2.1과 같다. 도출의 출발점' },
  { n:'3.2', p:'3a', f:'def', s:'3:6', u:['3.1'], t:r`G_{t+1}=R_{t+1}+\gamma R_{t+2}+\gamma^2R_{t+3}+\cdots`, name:'다음 시점의 수익', d:'식 3.1에서 t를 t+1로 바꾼 것' },
  { n:'3.3', p:'3a', f:'def', k:1, s:'3:6', u:['3.1','3.2'], t:r`G_t=R_t+\gamma G_{t+1}`, name:'수익의 재귀 관계', d:'끝없는 합이 지금 보상과 다음 수익으로 접힌다',
    full:r`\begin{aligned}G_t&=R_t+\gamma R_{t+1}+\gamma^2R_{t+2}+\cdots\\&=R_t+\gamma(R_{t+1}+\gamma R_{t+2}+\cdots)\\&=R_t+\gamma G_{t+1}\end{aligned}` },
  { n:'3.4', p:'3a', f:'def', s:'3:6', u:['2.3'], t:r`v_\pi(s)=\E_\pi[G_t\mid S_t=s]`, name:'상태 가치 함수 (다시 보기)', d:'식 2.3과 같다' },
  { n:'3.5', p:'3a', f:'bell', s:'3:6', u:['3.3','3.4'], t:r`v_\pi(s)=\E_\pi[R_t\mid S_t=s]+\gamma\,\E_\pi[G_{t+1}\mid S_t=s]`, name:'두 기댓값으로 나누기', d:'즉시 보상과 다음부터의 수익',
    full:r`\begin{aligned}v_\pi(s)&=\E_\pi[G_t\mid S_t=s]\\&=\E_\pi[R_t+\gamma G_{t+1}\mid S_t=s]\\&=\E_\pi[R_t\mid S_t=s]+\gamma\,\E_\pi[G_{t+1}\mid S_t=s]\end{aligned}` },
  { n:'3.6', p:'3a', f:'bell', k:1, s:'3:9', u:['3.5'], t:r`v_\pi(s)=\sum_{a,s'}\pi(a\mid s)\,\p\,\bk{v_\pi(s')}`, name:'벨만 방정식 (v)', d:'지금 상태의 가치를 다음 상태의 가치로 표현',
    full:r`\begin{aligned}v_\pi(s)&=\E_\pi[R_t\mid S_t=s]+\gamma\,\E_\pi[G_{t+1}\mid S_t=s]\\&=\sum_{a,s'}\pi(a\mid s)\,\p\,r(s,a,s')+\gamma\sum_{a,s'}\pi(a\mid s)\,\p\,v_\pi(s')\\&=\sum_{a,s'}\pi(a\mid s)\,\p\,\bk{v_\pi(s')}\end{aligned}` },
  { n:'3.7', p:'3a', f:'bell', s:'3:9', u:['3.6'], t:r`v_\pi(s)=\sum_a\pi(a\mid s)\sum_{s'}\p\,\bk{v_\pi(s')}`, name:'벨만 방정식 (합을 나눈 꼴)', d:'행동에 대한 합과 다음 상태에 대한 합을 분리' },
  { n:'3.8', p:'3a', f:'bell', s:'3:9', u:['3.7','x2a'], t:r`v_\pi(s)=\sum_a\pi(a\mid s)\,\bk{v_\pi(s')}`, name:'벨만 방정식 (결정적 전이)', d:'s′ = f(s, a)이면 s′에 대한 합이 사라진다',
    full:r`\begin{gathered}s'=f(s,a)\text{이면}\\v_\pi(s)=\sum_a\pi(a\mid s)\,\bk{v_\pi(s')}\end{gathered}` },
  { n:'3.9', p:'3a', f:'bell', s:'3:12', u:['3.8'], t:r`-0.55\,v_\pi(L1)+0.45\,v_\pi(L2)=0`, name:'두 칸 예제: L1의 식', d:'무작위 정책일 때 L1의 벨만 방정식을 정리',
    full:r`\begin{aligned}v_\pi(L1)&=0.5\{-1+0.9\,v_\pi(L1)\}+0.5\{1+0.9\,v_\pi(L2)\}\\\Rightarrow\;&-0.55\,v_\pi(L1)+0.45\,v_\pi(L2)=0\end{aligned}` },
  { n:'3.10', p:'3a', f:'bell', s:'3:12', u:['3.8'], t:r`0.45\,v_\pi(L1)-0.55\,v_\pi(L2)=0.5`, name:'두 칸 예제: L2의 식', d:'식 3.9와 연립하면 −2.25, −2.75',
    full:r`\begin{aligned}v_\pi(L2)&=0.5\{0+0.9\,v_\pi(L1)\}+0.5\{-1+0.9\,v_\pi(L2)\}\\\Rightarrow\;&0.45\,v_\pi(L1)-0.55\,v_\pi(L2)=0.5\end{aligned}` },
  /* ---------------- 3장 뒤 ---------------- */
  { n:'3.11', p:'3b', f:'def', s:'3:16', u:['3.12'], t:r`v_\pi(s)=\sum_a\pi(a\mid s)\,q_\pi(s,a)`, name:'v와 q의 관계', d:'q를 정책의 확률로 평균하면 v' },
  { n:'3.12', p:'3b', f:'def', k:1, s:'3:16', u:['2.3','3.3'], t:r`q_\pi(s,a)=\E_\pi[R_t+\gamma G_{t+1}\mid S_t=s,A_t=a]`, name:'행동 가치 함수 (Q 함수)', d:'첫 행동을 a로 정해 놓은 가치',
    full:r`\begin{aligned}q_\pi(s,a)&=\E_\pi[G_t\mid S_t=s,A_t=a]\\&=\E_\pi[R_t+\gamma G_{t+1}\mid S_t=s,A_t=a]\end{aligned}` },
  { n:'3.13', p:'3b', f:'bell', s:'3:17', u:['3.12'], t:r`q_\pi(s,a)=\sum_{s'}\p\,\bk{v_\pi(s')}`, name:'q를 v로 표현', d:'한 걸음 나아간 뒤의 가치는 v로 쓴다',
    full:r`\begin{aligned}q_\pi(s,a)&=\E_\pi[R_t+\gamma G_{t+1}\mid S_t=s,A_t=a]\\&=\E_\pi[R_t\mid S_t=s,A_t=a]+\gamma\,\E_\pi[G_{t+1}\mid S_t=s,A_t=a]\\&=\sum_{s'}\p\,r(s,a,s')+\gamma\sum_{s'}\p\,\E_\pi[G_{t+1}\mid S_{t+1}=s']\\&=\sum_{s'}\p\,\bk{\E_\pi[G_{t+1}\mid S_{t+1}=s']}\\&=\sum_{s'}\p\,\bk{v_\pi(s')}\end{aligned}` },
  { n:'3.14', p:'3b', f:'bell', k:1, s:'3:17', u:['3.11','3.13'], t:r`q_\pi(s,a)=\sum_{s'}\p\Big\{r(s,a,s')+\gamma\sum_{a'}\pi(a'\mid s')\,q_\pi(s',a')\Big\}`, name:'벨만 방정식 (q)', d:'식 3.13의 v를 식 3.11로 바꾼 것' },
  { n:'3.15', p:'3b', f:'opt', s:'3:19', u:['3.7'], t:r`v_*(s)=\sum_a\pi_*(a\mid s)\sum_{s'}\p\,\bk{v_*(s')}`, name:'최적 정책의 벨만 방정식', d:'식 3.7의 π에 최적 정책을 넣은 것' },
  { n:'3.16', p:'3b', f:'opt', k:1, s:'3:19', u:['3.15'], t:r`v_*(s)=\max_a\sum_{s'}\p\,\bk{v_*(s')}`, name:'벨만 최적 방정식 (v)', d:'최적 정책은 가장 좋은 행동만 고르므로 평균이 max로' },
  { n:'3.17', p:'3b', f:'opt', s:'3:20', u:['3.14'], t:r`q_*(s,a)=\sum_{s'}\p\Big\{r(s,a,s')+\gamma\sum_{a'}\pi_*(a'\mid s')\,q_*(s',a')\Big\}`, name:'최적 정책의 벨만 방정식 (q)', d:'식 3.14의 π에 최적 정책을 넣은 것' },
  { n:'3.18', p:'3b', f:'opt', k:1, s:'3:20', u:['3.17'], t:r`q_*(s,a)=\sum_{s'}\p\Big\{r(s,a,s')+\gamma\max_{a'}q_*(s',a')\Big\}`, name:'벨만 최적 방정식 (q)', d:'Q 러닝의 이론적 바탕' },
  { n:'3.19', p:'3b', f:'opt', s:'3:22', u:['3.16','x2a'], t:r`v_*(s)=\max_a\bk{v_*(s')}`, name:'벨만 최적 방정식 (결정적 전이)', d:'s′ = f(s, a)일 때. 두 칸 예제에 쓴다',
    full:r`\begin{gathered}s'=f(s,a)\text{일 때}\\v_*(s)=\max_a\bk{v_*(s')}\end{gathered}` },
  { n:'3.20', p:'3b', f:'pol', k:1, s:'3:23', u:['3.18'], t:r`\mu_*(s)=\am_a q_*(s,a)`, name:'최적 정책 (q로)', d:'q가 가장 큰 행동을 고르면 끝. 모델이 필요 없다' },
  { n:'3.21', p:'3b', f:'pol', s:'3:23', u:['3.20','3.13'], t:r`\mu_*(s)=\am_a\sum_{s'}\p\,\bk{v_*(s')}`, name:'최적 정책 (v로)', d:'v로 고르려면 환경 모델 p와 r이 필요' },
  /* ---------------- 4장 앞 ---------------- */
  { n:'4.1', p:'4a', f:'bell', s:'4:5', u:['3.6'], t:r`v_\pi(s)=\sum_{a,s'}\pi(a\mid s)\,\p\,\bk{v_\pi(s')}`, name:'벨만 방정식 (다시 보기)', d:'식 3.6과 같다' },
  { n:'4.2', p:'4a', f:'upd', k:1, s:'4:5', u:['4.1'], t:r`V_{k+1}(s)=\sum_{a,s'}\pi(a\mid s)\,\p\,\bk{V_k(s')}`, name:'반복적 정책 평가', d:'벨만 방정식의 등호를 갱신으로 바꾼다' },
  { n:'4.3', p:'4a', f:'upd', s:'4:5', u:['4.2','x2a'], t:r`V_{k+1}(s)=\sum_a\pi(a\mid s)\,\bk{V_k(s')}`, name:'정책 평가 (결정적 전이)', d:'s′ = f(s, a)일 때. 코드가 이 식을 따른다',
    full:r`\begin{gathered}s'=f(s,a)\text{일 때}\\V_{k+1}(s)=\sum_a\pi(a\mid s)\,\bk{V_k(s')}\end{gathered}` },
  { n:'4.4', p:'4a', f:'pol', s:'4:15', u:['3.20'], t:r`\mu_*(s)=\am_a q_*(s,a)`, name:'최적 정책 (다시 보기)', d:'식 3.20과 같다' },
  { n:'4.5', p:'4a', f:'pol', s:'4:15', u:['4.4','3.21'], t:r`\mu_*(s)=\am_a\sum_{s'}\p\,\bk{v_*(s')}`, name:'최적 정책 (v로, 다시 보기)', d:'식 3.21과 같다' },
  { n:'4.6', p:'4a', f:'pol', s:'4:15', u:['4.4'], t:r`\mu'(s)=\am_a q_\mu(s,a)`, name:'탐욕화', d:'최적이 아닌 정책 μ의 q로도 argmax를 해 본다' },
  { n:'4.7', p:'4a', f:'pol', k:1, s:'4:15', u:['4.6','4.5'], t:r`\mu'(s)=\am_a\sum_{s'}\p\,\bk{v_\mu(s')}`, name:'정책 개선', d:'평가한 가치로 더 나은 정책을 만든다' },
  { n:'4.8', p:'4a', f:'pol', s:'4:18', u:['4.7','x2a'], t:r`\mu'(s)=\am_a\bk{v_\mu(s')}`, name:'정책 개선 (결정적 전이)', d:'s′ = f(s, a)일 때',
    full:r`\begin{gathered}s'=f(s,a)\text{일 때}\\\mu'(s)=\am_a\bk{v_\mu(s')}\end{gathered}` },
  /* ---------------- 4장 뒤 ---------------- */
  { n:'4.8b', label:'4.8 (2)', p:'4b', f:'pol', s:'4:23', u:['4.7'], t:r`\mu(s)=\am_a\sum_{s'}\p\,\bk{V(s')}`, name:'개선 단계', d:'추정치 V로 쓴 정책 개선. 원본 그림에도 번호가 4.8' },
  { n:'4.9', p:'4b', f:'upd', s:'4:23', u:['4.2'], t:r`V'(s)=\sum_{a,s'}\pi(a\mid s)\,\p\,\bk{V(s')}`, name:'평가 단계', d:'갱신 전을 V, 갱신 후를 V′로 쓴 식 4.2' },
  { n:'4.10', p:'4b', f:'upd', s:'4:23', u:['4.9','x2b'], t:r`V'(s)=\sum_{s'}\p\,\bk{V(s')}`, name:'평가 단계 (결정적 정책)', d:'a = μ(s)이면 행동에 대한 합이 사라진다',
    full:r`\begin{gathered}a=\mu(s)\text{일 때}\\V'(s)=\sum_{s'}\p\,\bk{V(s')}\end{gathered}` },
  { n:'4.11', p:'4b', f:'upd', k:1, s:'4:24', u:['4.10','4.8b','3.16'], t:r`V'(s)=\max_a\sum_{s'}\p\,\bk{V(s')}`, name:'가치 반복법', d:'개선과 평가를 max 하나로 합친다' },
  { n:'4.12', p:'4b', f:'pol', s:'4:24', u:['4.11','4.5'], t:r`\mu_*(s)=\am_a\sum_{s'}\p\,\bk{V_*(s')}`, name:'가치 반복 후 최적 정책', d:'수렴한 V로 마지막에 한 번만 탐욕화' },
  { n:'4.13', p:'4b', f:'upd', s:'4:25', u:['4.11','x2a'], t:r`V'(s)=\max_a\bk{V(s')}`, name:'가치 반복법 (결정적 전이)', d:'s′ = f(s, a)일 때. 코드가 이 식을 따른다',
    full:r`\begin{gathered}s'=f(s,a)\text{일 때}\\V'(s)=\max_a\bk{V(s')}\end{gathered}` },
  /* ---------------- 5장 ---------------- */
  { n:'5.1', p:'5', f:'def', s:'5:9', u:['2.3'], t:r`v_\pi(s)=\E_\pi[G\mid s]`, name:'구하려는 가치', d:'식 2.3을 간단히 쓴 것' },
  { n:'5.2', p:'5', f:'def', k:1, s:'5:9', u:['5.1','1.1'], t:r`V_\pi(s)=\frac{G^{(1)}+G^{(2)}+\cdots+G^{(n)}}{n}`, name:'몬테카를로 추정', d:'기댓값 대신 실제로 얻은 수익 n개를 평균' },
  { n:'x5a', p:'5', f:'upd', s:'5:9', u:['5.2','1.5'], t:r`V_n(s)=V_{n-1}(s)+\frac1n\{G^{(n)}-V_{n-1}(s)\}`, name:'V의 증분 평가', d:'식 1.5와 같은 꼴로 평균을 갱신',
    full:r`\begin{aligned}\text{일반적인 방식:}\quad&V_n(s)=\frac{G^{(1)}+G^{(2)}+\cdots+G^{(n)}}{n}\\\text{증분 방식:}\quad&V_n(s)=V_{n-1}(s)+\frac1n\{G^{(n)}-V_{n-1}(s)\}\end{aligned}` },
  { n:'5.3', p:'5', f:'pol', s:'5:18', u:['3.20'], t:r`\mu(s)=\am_a Q(s,a)`, name:'Q로 개선', d:'모델 없이도 정책을 개선할 수 있다' },
  { n:'5.4', p:'5', f:'pol', s:'5:18', u:['5.3','4.8b'], t:r`\mu(s)=\am_a\sum_{s'}\p\,\bk{V(s')}`, name:'V로 개선', d:'p와 r을 알아야 하므로 몬테카를로법에서는 쓸 수 없다' },
  { n:'5.5', p:'5', f:'upd', k:1, s:'5:18', u:['x5a','5.3'], t:r`Q_n(s,a)=Q_{n-1}(s,a)+\frac1n\{G^{(n)}-Q_{n-1}(s,a)\}`, name:'Q의 증분 평가', d:'V 대신 Q를 평가해 모델 없이 제어',
    full:r`\begin{aligned}\text{일반적인 방식:}\quad&Q_n(s,a)=\frac{G^{(1)}+G^{(2)}+\cdots+G^{(n)}}{n}\\\text{증분 방식:}\quad&Q_n(s,a)=Q_{n-1}(s,a)+\frac1n\{G^{(n)}-Q_{n-1}(s,a)\}\end{aligned}` },
  { n:'5.6', p:'5', f:'def', s:'5:25', u:[], t:r`\E_\pi[x]=\sum x\,\frac{\pi(x)}{b(x)}\,b(x)`, name:'b를 곱하고 나누기', d:'값은 그대로 두고 b의 기댓값으로 바꿀 준비',
    full:r`\begin{aligned}\E_\pi[x]&=\sum x\,\pi(x)\\&=\sum x\,\frac{b(x)}{b(x)}\,\pi(x)\\&=\sum x\,\frac{\pi(x)}{b(x)}\,b(x)\end{aligned}` },
  { n:'5.7', p:'5', f:'def', k:1, s:'5:25', u:['5.6'], t:r`\E_\pi[x]=\E_b\Big[x\,\frac{\pi(x)}{b(x)}\Big]`, name:'중요도 샘플링', d:'b의 샘플에 π/b를 곱해 π의 기댓값을 구한다',
    full:r`\begin{aligned}\E_\pi[x]&=\sum x\,\frac{\pi(x)}{b(x)}\,b(x)\\&=\E_b\Big[x\,\frac{\pi(x)}{b(x)}\Big]\end{aligned}` },
  /* ---------------- 부록 A ---------------- */
  { n:'A.1', p:'A', f:'def', k:1, s:'5:29', u:['3.12','5.7'], t:r`q_\pi(s,a)=\E_b[\rho\,G\mid s,a]`, name:'오프-정책 몬테카를로', d:'b로 얻은 수익 G에 가중치 ρ를 곱해 평균' },
  { n:'A.2', p:'A', f:'def', s:'5:29', u:['x2a','x2b'], t:r`\Pr(\text{trajectory}\mid b)=p(S_{t+1}\mid S_t,A_t)\,b(A_{t+1}\mid S_{t+1})\cdots p(S_T\mid S_{T-1},A_{T-1})`, name:'b로 궤적이 나올 확률', d:'전이 확률과 행동 확률을 번갈아 곱한다' },
  { n:'A.3', p:'A', f:'def', s:'5:29', u:['x2a','x2b'], t:r`\Pr(\text{trajectory}\mid\pi)=p(S_{t+1}\mid S_t,A_t)\,\pi(A_{t+1}\mid S_{t+1})\cdots p(S_T\mid S_{T-1},A_{T-1})`, name:'π로 궤적이 나올 확률', d:'식 A.2에서 b만 π로 바뀐다' },
  { n:'A.4', p:'A', f:'def', s:'5:29', u:['A.2','A.3'], t:r`\rho=\frac{\Pr(\text{trajectory}\mid\pi)}{\Pr(\text{trajectory}\mid b)}=\frac{\pi(A_{t+1}\mid S_{t+1})}{b(A_{t+1}\mid S_{t+1})}\cdots\frac{\pi(A_{T-1}\mid S_{T-1})}{b(A_{T-1}\mid S_{T-1})}`, name:'궤적의 가중치 ρ', d:'전이 확률이 약분되어 정책의 비율만 남는다' },
  /* ---------------- 6장 앞 ---------------- */
  { n:'6.1', p:'6a', f:'def', s:'6:4', u:['2.1'], t:r`G_t=R_t+\gamma R_{t+1}+\gamma^2R_{t+2}+\cdots`, name:'수익 (다시 보기)', d:'식 2.1과 같다' },
  { n:'6.2', p:'6a', f:'def', s:'6:4', u:['6.1','3.3'], t:r`G_t=R_t+\gamma G_{t+1}`, name:'수익의 재귀 관계 (다시 보기)', d:'식 3.3과 같다' },
  { n:'6.3', p:'6a', f:'def', s:'6:4', u:['2.3'], t:r`v_\pi(s)=\E_\pi[G_t\mid S_t=s]`, name:'가치 함수: 몬테카를로의 출발점', d:'G를 끝까지 샘플링하면 몬테카를로법' },
  { n:'6.4', p:'6a', f:'def', s:'6:4', u:['6.2','6.3'], t:r`v_\pi(s)=\E_\pi[R_t+\gamma G_{t+1}\mid S_t=s]`, name:'가치 함수: DP의 출발점', d:'한 단계만 펼치면 벨만 방정식으로 이어진다' },
  { n:'6.5', p:'6a', f:'upd', k:1, s:'6:4', u:['6.3','5.2','1.6'], t:r`V'_\pi(S_t)=V_\pi(S_t)+\alpha\{G_t-V_\pi(S_t)\}`, name:'몬테카를로법 갱신', d:'목표는 G. 에피소드가 끝나야 알 수 있다' },
  { n:'6.6', p:'6a', f:'bell', s:'6:4', u:['6.4','3.6'], t:r`v_\pi(s)=\sum_{a,s'}\pi(a\mid s)\,\p\,\bk{v_\pi(s')}`, name:'벨만 방정식 (다시 보기)', d:'식 3.6과 같다' },
  { n:'6.7', p:'6a', f:'upd', s:'6:4', u:['6.6','4.2'], t:r`V'_\pi(s)=\sum_{a,s'}\pi(a\mid s)\,\p\,\bk{V_\pi(s')}`, name:'DP 갱신', d:'다음 상태의 추정치를 쓰지만 모델이 필요' },
  { n:'6.8', p:'6a', f:'bell', s:'6:5', u:['6.6'], t:r`v_\pi(s)=\E_\pi[R_t+\gamma v_\pi(S_{t+1})\mid S_t=s]`, name:'벨만 방정식 (기댓값 꼴)', d:'괄호 안을 샘플로 바꾸면 TD법' },
  { n:'6.9', p:'6a', f:'upd', k:1, s:'6:5', u:['6.8','6.5'], t:r`V'_\pi(S_t)=V_\pi(S_t)+\alpha\{R_t+\gamma V_\pi(S_{t+1})-V_\pi(S_t)\}`, name:'TD법', d:'목표는 R + γV. 한 걸음마다 모델 없이 갱신' },
  { n:'x6a', p:'6a', f:'def', s:'6:23', u:['3.3','6.9'], t:r`G_t^{(n)}=R_t+\gamma R_{t+1}+\cdots+\gamma^{n-1}R_{t+n-1}+\gamma^nV(S_{t+n})`, name:'n단계 TD 목표', d:'n = 1이면 TD법, 끝까지 가면 몬테카를로법' },
  /* ---------------- 6장 뒤 ---------------- */
  { n:'6.10', p:'6b', f:'upd', k:1, s:'6:10', u:['6.9','3.14'], t:r`Q'_\pi(S_t,A_t)=Q_\pi(S_t,A_t)+\alpha\{R_t+\gamma Q_\pi(S_{t+1},A_{t+1})-Q_\pi(S_t,A_t)\}`, name:'SARSA', d:'TD법의 V를 Q로 바꾼 것' },
  { n:'6.11', tall:1.6, p:'6b', f:'pol', s:'6:10', u:['5.3'], t:r`\pi'(a\mid S_t)=\begin{cases}\am\limits_aQ_\pi(S_t,a)&(1-\varepsilon\text{의 확률})\\\text{무작위 행동}&(\varepsilon\text{의 확률})\end{cases}`, name:'ε-탐욕 정책으로 개선', d:'대부분 탐욕, 가끔 탐색' },
  { n:'6.12', p:'6b', f:'upd', s:'6:13', u:['6.10'], t:r`Q'_\pi(S_t,A_t)=Q_\pi(S_t,A_t)+\alpha\{R_t+\gamma Q_\pi(S_{t+1},A_{t+1})-Q_\pi(S_t,A_t)\}`, name:'SARSA (샘플 표시)', d:'다음 행동을 대상 정책 π에서 뽑는다',
    full:r`\begin{gathered}\text{샘플링: }A_{t+1}\sim\pi\\Q'_\pi(S_t,A_t)=Q_\pi(S_t,A_t)+\alpha\{R_t+\gamma Q_\pi(S_{t+1},A_{t+1})-Q_\pi(S_t,A_t)\}\end{gathered}` },
  { n:'6.13', p:'6b', f:'upd', s:'6:13', u:['6.12','5.7'], t:r`Q'_\pi(S_t,A_t)=Q_\pi(S_t,A_t)+\alpha\{\rho(R_t+\gamma Q_\pi(S_{t+1},A_{t+1}))-Q_\pi(S_t,A_t)\}`, name:'오프-정책 SARSA', d:'다음 행동을 b에서 뽑고 가중치 ρ로 보정',
    full:r`\begin{gathered}\text{샘플링: }A_{t+1}\sim b\\Q'_\pi(S_t,A_t)=Q_\pi(S_t,A_t)+\alpha\{\rho(R_t+\gamma Q_\pi(S_{t+1},A_{t+1}))-Q_\pi(S_t,A_t)\}\\[4pt]\rho=\frac{\pi(A_{t+1}\mid S_{t+1})}{b(A_{t+1}\mid S_{t+1})}\end{gathered}` },
  { n:'6.14', tall:1.35, p:'6b', f:'upd', k:1, s:'6:17', u:['6.10','3.18'], t:r`Q'(S_t,A_t)=Q(S_t,A_t)+\alpha\Big\{R_t+\gamma\max_aQ(S_{t+1},a)-Q(S_t,A_t)\Big\}`, name:'Q 러닝', d:'벨만 최적 방정식의 샘플 버전. ρ 보정이 필요 없다' },
  /* ---------------- 7장 ---------------- */
  { n:'7.1', p:'7', f:'def', s:'7:6', u:[], t:r`\mathbf a\cdot\mathbf b=a_1b_1+a_2b_2+\cdots+a_nb_n`, name:'벡터의 내적', d:'신경망 계산의 기본 단위' },
  { n:'7.2', tall:1.6, p:'7', f:'grad', k:1, s:'7:9', u:[], t:r`L=\frac1N\sum_{i=1}^{N}(Wx_i+b-y_i)^2`, name:'평균 제곱 오차', d:'예측과 정답의 차이를 제곱해 평균' },
  { n:'7.3', p:'7', f:'upd', s:'7:19', u:['6.14'], t:r`Q'(S_t,A_t)=Q(S_t,A_t)+\alpha\Big\{R_t+\gamma\max_aQ(S_{t+1},a)-Q(S_t,A_t)\Big\}`, name:'Q 러닝 (다시 보기)', d:'식 6.14와 같다' },
  { n:'7.4', p:'7', f:'upd', s:'7:19', u:['7.3'], t:r`Q'(S_t,A_t)=Q(S_t,A_t)+\alpha\{T-Q(S_t,A_t)\}`, name:'목표를 T로 묶기', d:'T를 정답 레이블로 보면 회귀 문제가 된다',
    full:r`\begin{gathered}Q'(S_t,A_t)=Q(S_t,A_t)+\alpha\{T-Q(S_t,A_t)\}\\T=R_t+\gamma\max_aQ(S_{t+1},a)\end{gathered}` },
  { n:'x7a', p:'7', f:'grad', k:1, s:'7:19', u:['7.4','7.2'], t:r`L(\theta)=\big(T-Q_\theta(S_t,A_t)\big)^2`, name:'신경망 Q 러닝의 손실', d:'표 대신 θ를 고쳐 손실을 줄인다',
    full:r`\begin{gathered}T=R_t+\gamma\max_aQ_\theta(S_{t+1},a)\\L(\theta)=\big(T-Q_\theta(S_t,A_t)\big)^2\end{gathered}` },
  /* ---------------- 8장 ---------------- */
  { n:'x8a', p:'8', f:'grad', k:1, s:'8:11', u:['x7a'], t:r`T=R_t+\gamma\max_aQ_{\theta^-}(S_{t+1},a)`, name:'DQN의 목표', d:'목표 계산은 가끔만 동기화하는 신경망 θ⁻로' ,
    full:r`\begin{gathered}T=R_t+\gamma\max_aQ_{\theta^-}(S_{t+1},a)\\L(\theta)=\big(T-Q_\theta(S_t,A_t)\big)^2\end{gathered}` },
  { n:'x8b', p:'8', f:'def', s:'8:19', u:['x8a'], t:r`\E\big[\max_aQ(s,a)\big]\ge\max_a\E\big[Q(s,a)\big]`, name:'max의 과대평가', d:'오차가 섞인 값의 max는 평균적으로 크다' },
  { n:'x8c', p:'8', f:'grad', s:'8:18', u:['x8a','x8b'], t:r`T=R_t+\gamma\,Q_{\theta^-}\!\big(S_{t+1},\am_aQ_\theta(S_{t+1},a)\big)`, name:'Double DQN의 목표', d:'행동은 θ로 고르고 평가는 θ⁻로' },
  { n:'x8d', p:'8', f:'def', s:'8:20', u:['x8a'], t:r`p_i=|\delta_i|+\epsilon,\quad P(i)=\frac{p_i}{\sum_kp_k}`, name:'우선순위 경험 재생', d:'TD 오차 δ가 큰 경험을 더 자주 뽑는다' },
  { n:'8.1', p:'8', f:'def', s:'8:20', u:['3.11','3.12'], t:r`A_\pi(s,a)=Q_\pi(s,a)-V_\pi(s)`, name:'어드밴티지 함수', d:'행동 a가 평균보다 얼마나 좋은가' },
  { n:'8.2', p:'8', f:'def', k:1, s:'8:20', u:['8.1'], t:r`Q_\pi(s,a)=A_\pi(s,a)+V_\pi(s)`, name:'Dueling DQN', d:'신경망이 A와 V를 따로 출력해 더한다' },
  /* ---------------- 9장 ---------------- */
  { n:'x9a', p:'9', f:'def', k:1, s:'9:4', u:['2.1'], t:r`J(\theta)=\Et[G(\tau)]`, name:'목적 함수', d:'정책 πθ로 얻는 수익의 기댓값' },
  { n:'x9b', p:'9', f:'grad', s:'9:4', u:['x9a'], t:r`\theta\leftarrow\theta+\alpha\nabla_\theta J(\theta)`, name:'경사 상승법', d:'목적 함수가 커지는 쪽으로 θ를 움직인다' },
  { n:'9.1', p:'9', f:'grad', k:1, s:'9:5', u:['x9a','D.1'], t:r`\nabla_\theta J(\theta)=\Et\Big[\sum_{t=0}^{T}G(\tau)\,\gl\Big]`, name:'정책 경사', d:'수익이 클수록 그 행동의 확률을 더 높인다',
    full:r`\begin{aligned}\nabla_\theta J(\theta)&=\nabla_\theta\Et[G(\tau)]\\&=\Et\Big[\sum_{t=0}^{T}G(\tau)\,\gl\Big]\end{aligned}` },
  { n:'9.2', p:'9', f:'grad', s:'9:6', u:['9.1'], t:r`\nabla_\theta J(\theta)\simeq\sum_{t=0}^{T}G(\tau)\,\gl`, name:'샘플 하나로 근사', d:'궤적 τ를 하나 뽑아 기댓값을 대신한다',
    full:r`\begin{gathered}\text{샘플링: }\tau\sim\pi_\theta\\\nabla_\theta J(\theta)\simeq\sum_{t=0}^{T}G(\tau)\,\gl\end{gathered}` },
  { n:'9.3', p:'9', f:'grad', k:1, s:'9:9', u:['9.1','2.1'], t:r`\nabla_\theta J(\theta)=\Et\Big[\sum_{t=0}^{T}G_t\,\gl\Big]`, name:'REINFORCE', d:'시점 t 이후의 보상만 쓴다',
    full:r`\begin{gathered}\nabla_\theta J(\theta)=\Et\Big[\sum_{t=0}^{T}G_t\,\gl\Big]\\G_t=R_t+\gamma R_{t+1}+\cdots+\gamma^{T-t}R_T\end{gathered}` },
  { n:'9.4', p:'9', f:'grad', s:'9:13', u:['9.3','D.4'], t:r`\nabla_\theta J(\theta)=\Et\Big[\sum_{t=0}^{T}(G_t-b(S_t))\,\gl\Big]`, name:'베이스라인', d:'b(S)를 빼도 기댓값은 같고 분산은 줄일 수 있다' },
  { n:'9.5', p:'9', f:'grad', s:'9:16', u:['9.4'], t:r`\nabla_\theta J(\theta)=\Et\Big[\sum_{t=0}^{T}(G_t-V_w(S_t))\,\gl\Big]`, name:'가치 함수를 베이스라인으로', d:'b 자리에 가치 신경망 V를 넣는다' },
  { n:'9.6', p:'9', f:'grad', k:1, s:'9:16', u:['9.5','6.9'], t:r`\nabla_\theta J(\theta)=\Et\Big[\sum_{t=0}^{T}(R_t+\gamma V_w(S_{t+1})-V_w(S_t))\,\gl\Big]`, name:'행위자-비평자', d:'G를 TD 목표로 바꿔 매 단계 학습' },
  /* ---------------- 부록 D ---------------- */
  { n:'D.1', p:'D', f:'grad', k:1, s:'9:19', u:['x9a'], t:r`\nabla_\theta J(\theta)=\Et[G(\tau)\,\nabla_\theta\log\Pr(\tau\mid\theta)]`, name:'정책 경사의 도출', d:'로그-기울기 트릭으로 기댓값 꼴을 만든다',
    full:r`\begin{aligned}\nabla_\theta J(\theta)&=\nabla_\theta\Et[G(\tau)]\\&=\nabla_\theta\sum_\tau\Pr(\tau\mid\theta)\,G(\tau)&&(\text{기댓값 확장})\\&=\sum_\tau\nabla_\theta(\Pr(\tau\mid\theta)\,G(\tau))&&(\nabla_\theta\text{를 }\textstyle\sum\text{ 안으로 이동})\\&=\sum_\tau\{G(\tau)\nabla_\theta\Pr(\tau\mid\theta)+\Pr(\tau\mid\theta)\nabla_\theta G(\tau)\}&&(\text{곱의 미분})\\&=\sum_\tau G(\tau)\nabla_\theta\Pr(\tau\mid\theta)&&(\nabla_\theta G(\tau)\text{는 항상 }0)\\&=\sum_\tau G(\tau)\Pr(\tau\mid\theta)\frac{\nabla_\theta\Pr(\tau\mid\theta)}{\Pr(\tau\mid\theta)}&&(\text{분자, 분모에 같은 값 곱하기})\\&=\sum_\tau G(\tau)\Pr(\tau\mid\theta)\,\nabla_\theta\log\Pr(\tau\mid\theta)&&(\text{로그-기울기 트릭})\\&=\Et[G(\tau)\,\nabla_\theta\log\Pr(\tau\mid\theta)]\end{aligned}` },
  { n:'D.2', p:'D', f:'def', s:'9:20', u:[], t:r`\E_{x\sim P_\theta}[\nabla_\theta\log P_\theta(x)]=0`, name:'로그 확률 기울기의 기댓값', d:'확률의 합이 항상 1이므로 기울기의 기댓값은 0' },
  { n:'D.3', p:'D', f:'def', s:'9:20', u:['D.2'], t:r`\E_{A_t\sim\pi_\theta}[\gl]=0`, name:'정책에 적용', d:'식 D.2의 확률 분포에 정책 πθ를 넣는다' },
  { n:'D.4', p:'D', f:'def', s:'9:20', u:['D.3'], t:r`\E_{A_t\sim\pi_\theta}[b(S_t)\,\gl]=0`, name:'베이스라인이 허용되는 이유', d:'b(S)는 행동과 무관하므로 곱해도 0' },
  /* ---------------- 10장 ---------------- */
  { n:'x10a', p:'10', f:'grad', s:'10:8', u:['x8a','x2b'], t:r`\max_\theta\,Q_\phi\big(s,\mu_\theta(s)\big)`, name:'DDPG', d:'Q가 커지는 연속 행동을 내도록 정책 μθ를 학습' },
  { n:'x10b', p:'10', f:'grad', k:1, s:'10:9', u:['9.6','8.1','5.7'], t:r`L(\theta)=\E\Big[\min\big(r_t(\theta)\hat A_t,\ \operatorname{clip}(r_t(\theta),1-\epsilon,1+\epsilon)\hat A_t\big)\Big]`, name:'PPO 클리핑 목적 함수', d:'새 정책이 이전 정책에서 크게 벗어나지 않게 제한',
    full:r`\begin{gathered}L(\theta)=\E\Big[\min\big(r_t(\theta)\hat A_t,\ \operatorname{clip}(r_t(\theta),1-\epsilon,1+\epsilon)\hat A_t\big)\Big]\\r_t(\theta)=\frac{\pi_\theta(A_t\mid S_t)}{\pi_{\theta_{\text{old}}}(A_t\mid S_t)}\end{gathered}` }
  ];
  /* 장별 슬라이드 (p와 짝) */
  const parts = [
    { p:'1',  title:'1장 밴디트 문제', sub:'평균을 한 번에 하나씩 갱신한다' },
    { p:'2',  title:'2장 마르코프 결정 과정', sub:'목표를 수식으로 적는다' },
    { p:'3a', title:'3장 벨만 방정식 (1)', sub:'수익의 재귀 관계에서 벨만 방정식까지' },
    { p:'3b', title:'3장 벨만 방정식 (2)', sub:'Q 함수와 벨만 최적 방정식' },
    { p:'4a', title:'4장 동적 프로그래밍 (1)', sub:'정책 평가와 정책 개선' },
    { p:'4b', title:'4장 동적 프로그래밍 (2)', sub:'평가와 개선을 합친 가치 반복법' },
    { p:'5',  title:'5장 몬테카를로법', sub:'기댓값 대신 샘플 평균' },
    { p:'A',  title:'부록 A 오프-정책 몬테카를로법', sub:'궤적 전체의 가중치 ρ' },
    { p:'6a', title:'6장 TD법 (1)', sub:'몬테카를로법과 DP를 합쳐 TD법으로' },
    { p:'6b', title:'6장 TD법 (2)', sub:'SARSA에서 Q 러닝으로' },
    { p:'7',  title:'7장 신경망과 Q 러닝', sub:'갱신식을 손실 함수로' },
    { p:'8',  title:'8장 DQN', sub:'목표를 안정시키고 개선한다' },
    { p:'9',  title:'9장 정책 경사법', sub:'괄호 안의 가중치만 바뀐다' },
    { p:'D',  title:'부록 D 정책 경사법 증명', sub:'식 9.1과 식 9.4의 근거' },
    { p:'10', title:'10장 한 걸음 더', sub:'책에는 번호 붙은 식이 없는 장' }
  ];
  /* 지도 배치: col·row 칸, span = 열 수 */
  const panels = [
    { id:'1', title:'1장 밴디트 문제', parts:['1'], x:0, row:0, span:2 },
    { id:'2', title:'2장 MDP', parts:['2'], x:2, row:0, span:1 },
    { id:'3', title:'3장 벨만 방정식', parts:['3a','3b'], x:3, row:0, span:3 },
    { id:'4', title:'4장 동적 프로그래밍', parts:['4a','4b'], x:6, row:0, span:2 },
    { id:'5', title:'5장 몬테카를로법 · 부록 A', parts:['5','A'], x:0, row:1, span:2 },
    { id:'6', title:'6장 TD법', parts:['6a','6b'], x:2, row:1, span:2 },
    { id:'7', title:'7장 신경망과 Q 러닝', parts:['7'], x:4, row:1, span:1 },
    { id:'8', title:'8장 DQN', parts:['8'], x:5, row:1, span:1 },
    { id:'10', title:'10장 한 걸음 더', parts:['10'], x:4, row:1, span:1, under:'7' },
    { id:'9', title:'9장 정책 경사법 · 부록 D', parts:['9','D'], x:6, row:1, span:2 }
  ];
  const files = { 1:'ch01_bandit', 2:'ch02_mdp', 3:'ch03_bellman', 4:'ch04_dp', 5:'ch05_mc', 6:'ch06_td', 7:'ch07_nn', 8:'ch08_dqn', 9:'ch09_pg', 10:'ch10_beyond' };
  return { list, parts, panels, fam, macros, files };
})();
