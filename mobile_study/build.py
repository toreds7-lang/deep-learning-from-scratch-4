"""휴대폰 앱을 한 번에 만든다.

    python mobile_study/build.py            웹 파일 → APK (mobile_study/RL-study.apk)
    python mobile_study/build.py --test     APK 를 만들기 전에 검사도 한다 (Node 와 Chrome 필요)

필요한 것: 파이썬 3.10 이상, JDK 17, Android SDK 36 (JAVA_HOME, ANDROID_HOME).
"""
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ANDROID, KEY, APK = HERE / "android", HERE / "android" / "rlstudy.keystore", HERE / "RL-study.apk"


def tool(name, *guesses):
    for g in guesses:
        if g.exists():
            return str(g)
    return shutil.which(name) or sys.exit(f"{name} 을(를) 찾지 못했습니다. README.md 의 '다시 만들기'를 보세요.")


def run(*cmd, cwd=HERE):
    if subprocess.run([str(c) for c in cmd], cwd=cwd).returncode:
        sys.exit("멈췄습니다: " + " ".join(str(c) for c in cmd))


def main():
    java, sdk = os.environ.get("JAVA_HOME"), os.environ.get("ANDROID_HOME")
    if not java or not sdk:
        sys.exit("JAVA_HOME 과 ANDROID_HOME 환경 변수가 필요합니다.")
    print("1. 웹 파일 만들기", flush=True)
    run(sys.executable, "tools/build_web.py")
    if "--test" in sys.argv:
        node = tool("node", Path("C:/Program Files/nodejs/node.exe"))
        for t in ("slides", "lessons", "touch"):
            print(f"   검사: {t}", flush=True)
            run(node, f"tests/{t}.mjs")
    if not KEY.exists():
        print("2. 서명 키 만들기 (처음 한 번)", flush=True)
        keytool = tool("keytool", Path(java, "bin/keytool.exe"), Path(java, "bin/keytool"))
        run(keytool, "-genkeypair", "-keystore", KEY, "-alias", "rlstudy", "-storepass", "rlstudy", "-keypass", "rlstudy",
            "-keyalg", "RSA", "-keysize", "2048", "-validity", "36500", "-dname", "CN=RL Study")
    print("3. APK 만들기", flush=True)
    gradle = ANDROID / ("gradlew.bat" if os.name == "nt" else "gradlew")
    run(*([] if os.name == "nt" else ["sh"]), gradle, "assembleRelease", "-q", cwd=ANDROID)
    shutil.copyfile(ANDROID / "app/build/outputs/apk/release/app-release.apk", APK)
    v = json.loads((HERE / "version.json").read_text(encoding="utf-8"))
    print(f"\n완성: {APK}  (버전 {v['name']}, {APK.stat().st_size / 1e6:.1f} MB)")


if __name__ == "__main__":
    main()
