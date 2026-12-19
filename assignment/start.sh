#!/bin/sh
# macOS, Linux용 실행 파일
cd "$(dirname "$0")" || exit 1
PY=.venv/bin/python
if ! "$PY" -c "import torch, numpy" >/dev/null 2>&1; then
  echo "처음 한 번만 PyTorch를 설치합니다. 몇 분 걸립니다."
  [ -x "$PY" ] || python3 -m venv .venv || exit 1
  "$PY" -m pip install -r student/requirements.txt || exit 1
fi
exec "$PY" -X utf8 tournament/server.py "$@"
