"""제출물 읽기: zip과 폴더에서 에이전트를 찾고, 실행하기 전에 코드를 훑어봅니다."""
import ast
import hashlib
import io
import re
import time
import zipfile
from pathlib import Path, PurePosixPath

MAX_FILES = 2000
MAX_BYTES = 300_000_000       # 압축을 푼 전체 크기의 한도
KIT = {"gomoku.py", "referee.py", "check.py", "name.txt"}  # 나누어 준 파일. 대회에서는 원본을 씁니다
SKIP_DIRS = {"bots", "__pycache__", "__MACOSX", ".git", ".venv", "venv", ".idea", ".vscode"}

# 오목을 두는 데 필요 없는 기능입니다. 발견하면 사람이 확인할 때까지 실행하지 않습니다.
RISKY_MODULES = {"subprocess", "socket", "ctypes", "shutil", "urllib", "http", "requests", "ftplib", "smtplib",
                 "winreg", "webbrowser", "multiprocessing", "asyncio", "signal", "cffi", "httpx", "aiohttp"}
RISKY_CALLS = {"eval", "exec", "compile", "__import__"}
RISKY_OS = {"system", "popen", "remove", "removedirs", "rename", "replace", "kill", "environ", "startfile",
            "spawnl", "spawnv", "execv", "execl"}  # os.remove는 위험하지만 list.remove는 아닙니다
RISKY_ATTRS = {"unlink", "rmdir", "rmtree", "import_module", "write_text", "write_bytes"}
BINARY = {".exe", ".dll", ".pyd", ".so", ".dylib", ".bat", ".cmd", ".ps1", ".sh"}


class BadSubmission(Exception):
    pass


def zip_files(data):
    """zip을 {경로: 내용}으로 풉니다. Windows 탐색기가 만든 한글 파일 이름도 되살립니다."""
    try:
        archive = zipfile.ZipFile(io.BytesIO(data))
    except zipfile.BadZipFile:
        raise BadSubmission("zip 파일을 열 수 없습니다.") from None
    infos = [i for i in archive.infolist() if not i.is_dir()]
    if len(infos) > MAX_FILES or sum(i.file_size for i in infos) > MAX_BYTES:
        raise BadSubmission("zip 파일이 너무 큽니다.")
    files = {}
    for info in infos:
        name = info.filename
        if not info.flag_bits & 0x800:
            try:
                name = name.encode("cp437").decode("cp949")
            except UnicodeError:
                pass
        path = PurePosixPath(name.replace("\\", "/"))
        if path.is_absolute() or ".." in path.parts or ":" in name or SKIP_DIRS & set(path.parts):
            continue
        try:
            files[str(path)] = archive.read(info)
        except (RuntimeError, zipfile.BadZipFile, NotImplementedError):
            raise BadSubmission("zip 파일을 풀 수 없습니다(암호가 있거나 손상됨).") from None
    return files


def folder_files(folder):
    files, total = {}, 0
    for p in sorted(folder.rglob("*")):
        rel = p.relative_to(folder)
        if not p.is_file() or p.is_symlink() or SKIP_DIRS & set(rel.parts):
            continue
        total += p.stat().st_size
        if len(files) >= MAX_FILES or total > MAX_BYTES:
            raise BadSubmission("폴더가 너무 큽니다.")
        files[rel.as_posix()] = p.read_bytes()
    return files


def clean_name(name):
    name = re.sub(r"_\d+_assignsubmission_.*$", "", name)  # Moodle이 붙이는 꼬리표
    return re.sub(r"\s+", " ", re.sub(r"[\x00-\x1f<>\"\\/|?*:]", " ", name)).strip()[:24] or "이름 없음"


def find_agents(files, name, depth=0):
    """파일 묶음에서 에이전트를 찾아 [(이름, {경로: 내용})]으로 돌려줍니다.

    한 사람의 제출물도, 여러 사람의 제출물을 한꺼번에 묶은 LMS의 zip도 받습니다.
    """
    folders = sorted({PurePosixPath(p).parent for p in files if PurePosixPath(p).name == "agent.py"},
                     key=lambda d: (len(d.parts), str(d)))
    if folders:
        top = [d for d in folders if len(d.parts) == len(folders[0].parts)]
        found = []
        for d in top:
            inside = {str(PurePosixPath(p).relative_to(d)): data for p, data in files.items()
                      if d == PurePosixPath(".") or d in PurePosixPath(p).parents}
            label = inside.get("name.txt", b"").decode("utf-8-sig", "replace").strip()
            found.append((clean_name(label or (name if len(top) == 1 else d.name)),
                          {p: data for p, data in inside.items() if p not in KIT}))
        if depth or not any(p.endswith(".zip") for p in files):
            return found
    else:
        found = []
    if depth < 2:
        for p, data in sorted(files.items()):
            if p.lower().endswith(".zip"):
                try:
                    found += find_agents(zip_files(data), PurePosixPath(p).stem, depth + 1)
                except BadSubmission:
                    found.append((clean_name(PurePosixPath(p).stem), {}))
    return found


def read_path(path):
    """submissions 안의 항목 하나(zip 또는 폴더)를 읽습니다."""
    files = folder_files(path) if path.is_dir() else zip_files(path.read_bytes())
    return find_agents(files, path.name if path.is_dir() else path.stem)


def digest(files):
    h = hashlib.sha256()
    for p in sorted(files):
        h.update(p.encode() + b"\0" + hashlib.sha256(files[p]).digest())
    return h.hexdigest()[:16]


def stage(files, folder):
    """내용을 실행용 폴더에 씁니다. 폴더 이름이 내용의 해시라서 한 번만 씁니다."""
    if folder.exists():
        return
    part = folder.with_name(folder.name + ".part")
    for rel, data in files.items():
        p = part / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(data)
    for _ in range(20):  # Windows에서는 백신이 새 파일을 잠깐 잡고 있을 수 있습니다
        try:
            part.rename(folder)
            return
        except PermissionError:
            time.sleep(0.1)
    part.rename(folder)


def scan(files):
    """실행하기 전에 확인할 만한 코드를 [(파일, 줄, 내용)]으로 돌려줍니다.

    실수와 뻔한 문제를 찾는 용도입니다. 작정하고 숨긴 코드까지 막아 주지는 않습니다.
    """
    notes = []
    for rel, data in files.items():
        suffix = Path(rel).suffix.lower()
        if suffix in BINARY:
            notes.append((rel, 0, "실행 파일"))
        if suffix != ".py":
            continue
        text = data.decode("utf-8-sig", "replace")
        try:
            tree = ast.parse(text)
        except (SyntaxError, ValueError):
            continue  # 실행 검사에서 오류로 드러납니다
        lines = text.splitlines()
        for node in ast.walk(tree):
            risky = False
            if isinstance(node, ast.Import):
                risky = any(a.name.split(".")[0] in RISKY_MODULES for a in node.names)
            elif isinstance(node, ast.ImportFrom):
                risky = (node.module or "").split(".")[0] in RISKY_MODULES or \
                        (node.module == "os" and any(a.name in RISKY_OS | RISKY_ATTRS for a in node.names))
            elif isinstance(node, ast.Call) and isinstance(node.func, ast.Name):
                risky = node.func.id in RISKY_CALLS or (node.func.id == "open" and writes(node))
            elif isinstance(node, ast.Attribute):
                from_os = isinstance(node.value, ast.Name) and node.value.id == "os"
                risky = node.attr in RISKY_ATTRS or (from_os and node.attr in RISKY_OS)
            if risky:
                notes.append((rel, node.lineno, lines[node.lineno - 1].strip()[:160]))
    return sorted(set(notes))


def writes(call):
    mode = call.args[1] if len(call.args) > 1 else next((k.value for k in call.keywords if k.arg == "mode"), None)
    return mode is not None and not (isinstance(mode, ast.Constant) and set(str(mode.value)) <= set("rbt"))
