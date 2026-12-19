"""Claude Code CLI 를 튜터 엔진으로 부르는 얇은 래퍼.

- 학생의 PC에 설치된 claude 를 그대로 실행합니다. 로그인 정보는 Claude Code가 관리하며 이 앱은 읽거나 저장하지 않습니다.
- 도구는 읽기 전용(Read, Grep, Glob)이고 --restricted 로 이 저장소 폴더 안에서만 동작합니다.
"""
import json
import os
import shutil
import subprocess
import threading
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MODELS = {"sonnet", "haiku", "opus"}
NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0)


def find_claude():
    exe = os.environ.get("CLAUDE_BIN") or shutil.which("claude")
    if exe:
        return exe
    for p in (Path.home() / ".local/bin/claude.exe", Path.home() / ".local/bin/claude", Path("/opt/homebrew/bin/claude"), Path("/usr/local/bin/claude")):
        if p.exists():
            return str(p)
    return None


def _env():
    env = dict(os.environ)
    for k in ("CLAUDECODE", "CLAUDE_CODE_ENTRYPOINT"):   # 다른 Claude Code 세션 안에서 켰을 때의 흔적 제거
        env.pop(k, None)
    return env


def status():
    """설치·로그인 상태. 이메일이나 조직 이름은 화면으로 보내지 않는다."""
    exe = find_claude()
    if not exe:
        return {"installed": False, "ready": False}
    out = {"installed": True, "ready": False, "version": ""}
    try:
        run = lambda *a: subprocess.run([exe, *a], capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=25, env=_env(), creationflags=NO_WINDOW)
        out["version"] = run("--version").stdout.split(" ")[0].strip()
        raw = run("auth", "status").stdout
        info = json.loads(raw[raw.index("{"):raw.rindex("}") + 1])
        out.update(ready=bool(info.get("loggedIn")), method=info.get("authMethod", ""), plan=info.get("subscriptionType") or "", expires=info.get("loginExpiresAt") or "")
    except Exception as e:  # 상태를 못 읽어도 질문은 시도할 수 있게 둔다
        out.update(ready=True, unknown=type(e).__name__)
    return out


class Ask:
    """질문 하나. events() 가 {type: delta|tool|usage|done|error} 를 차례로 내보낸다."""
    live = {}

    def __init__(self, id, system, prompt, model="sonnet", tools=True, effort="low", tmp=None):
        self.id, self.prompt, self.stopped = id, prompt, False
        exe = find_claude()
        if not exe:
            raise FileNotFoundError("claude")
        self.sysfile = Path(tmp) / f"system-{id}.md"     # 명령줄 길이 제한(윈도 32K)을 피하려고 파일로 전달
        self.sysfile.write_text(system, encoding="utf-8")
        t = "Read,Grep,Glob" if tools else ""
        cmd = [exe, "-p", "--model", model if model in MODELS else "sonnet", "--effort", effort,
               "--restricted", "--tools", t, "--permission-mode", "dontAsk", "--permission-prompts", "none",
               "--strict-mcp-config", "--disable-slash-commands", "--no-session-persistence",
               "--system-prompt-file", str(self.sysfile),
               "--output-format", "stream-json", "--include-partial-messages", "--verbose"]
        if tools:
            cmd += ["--allowedTools", t]
        self.proc = subprocess.Popen(cmd, cwd=ROOT, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                                     text=True, encoding="utf-8", errors="replace", env=_env(), creationflags=NO_WINDOW)
        Ask.live[id] = self
        self.err = []
        threading.Thread(target=lambda: self.err.extend(self.proc.stderr), daemon=True).start()
        threading.Thread(target=self._feed, daemon=True).start()

    def _feed(self):
        try:
            self.proc.stdin.write(self.prompt)
            self.proc.stdin.close()
        except OSError:
            pass

    def stop(self):
        self.stopped = True
        if self.proc.poll() is not None:
            return
        if os.name == "nt":      # npm 으로 설치한 claude.cmd 는 자식 프로세스가 따로 있어, 트리째 끝내야 사용량이 더 들지 않는다
            subprocess.run(["taskkill", "/T", "/F", "/PID", str(self.proc.pid)], capture_output=True, creationflags=NO_WINDOW)
        if self.proc.poll() is None:
            self.proc.kill()

    def events(self):
        said, result = False, None
        try:
            for line in self.proc.stdout:
                try:
                    m = json.loads(line)
                except ValueError:
                    continue
                k = m.get("type")
                if k == "stream_event":
                    e = m["event"]
                    d = e.get("delta", {})
                    if e.get("type") == "content_block_delta" and d.get("type") == "text_delta":
                        said = True
                        yield {"type": "delta", "text": d["text"]}
                elif k == "assistant":
                    for c in m["message"].get("content", []):
                        if c.get("type") == "tool_use":
                            i = c.get("input", {})
                            what = i.get("file_path") or i.get("path") or i.get("pattern") or ""
                            yield {"type": "tool", "name": c["name"], "what": what.replace(str(ROOT), "").replace("\\", "/").lstrip("/")}
                elif k == "rate_limit_event":
                    r = m.get("rate_limit_info", {})
                    w = r.get("unifiedWindows", {}).get("five_hour", {})
                    if w:
                        yield {"type": "usage", "five_hour": w.get("utilization"), "resetsAt": w.get("resetsAt"), "status": r.get("status")}
                elif k == "result":
                    result = m
            self.proc.wait()
            if self.stopped:
                yield {"type": "done", "stopped": True}
            elif result and not result.get("is_error"):
                if not said and result.get("result"):
                    yield {"type": "delta", "text": result["result"]}
                yield {"type": "done"}
            else:
                yield {"type": "error", **explain((result or {}).get("result") or " ".join(self.err))}
        finally:
            self.close()

    def close(self):
        self.stop()
        Ask.live.pop(self.id, None)
        self.sysfile.unlink(missing_ok=True)


def explain(raw):
    """CLI 오류 → 학생이 다음에 할 일을 알 수 있는 안내문"""
    low = (raw or "").lower()
    if any(s in low for s in ("login", "logged", "authenticat", "oauth", "api key", "401")):
        return {"kind": "login", "message": "Claude Code에 로그인되어 있지 않습니다. 터미널에서 claude auth login 을 실행한 뒤 다시 질문해 주세요."}
    if any(s in low for s in ("limit", "429", "quota")):
        return {"kind": "limit", "message": "Claude 사용 한도에 도달했습니다. 한도가 초기화된 뒤 다시 질문하거나, 설정에서 더 가벼운 모델(Haiku)로 바꿔 보세요. 슬라이드·플로차트·연습은 계속 쓸 수 있습니다."}
    if any(s in low for s in ("overloaded", "529", "network", "connect", "timeout", "enotfound")):
        return {"kind": "network", "message": "Claude 서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 잠시 뒤 다시 시도해 주세요."}
    return {"kind": "other", "message": "답변을 받지 못했습니다. " + (raw or "").strip()[:300]}
