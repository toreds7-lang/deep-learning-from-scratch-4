#!/bin/sh
# macOS · Linux: sh study/start.sh
cd "$(dirname "$0")/.." || exit 1
check='import sys; sys.exit(sys.version_info < (3, 10))'
for p in python3 python python3.13 python3.12 python3.11 python3.10; do
  if command -v "$p" >/dev/null 2>&1 && "$p" -c "$check" 2>/dev/null; then exec "$p" study/server.py "$@"; fi
done
if command -v uv >/dev/null 2>&1; then exec uv run --no-project --python 3.11 study/server.py "$@"; fi
echo "Python 3.10 이상을 찾지 못했습니다. https://www.python.org/downloads/ 에서 설치한 뒤 다시 실행해 주세요."
exit 1
