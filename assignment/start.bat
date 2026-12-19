@echo off
chcp 65001 >nul
title Gomoku Tournament
cd /d "%~dp0"
set "PY=.venv\Scripts\python.exe"
if exist "%PY%" "%PY%" -c "import torch, numpy" >nul 2>nul && goto run

echo.
echo   First run: installing PyTorch. This takes a few minutes.
echo   처음 한 번만 PyTorch를 설치합니다. 몇 분 걸립니다.
echo.
set "UV="
where uv >nul 2>nul && set "UV=uv"
if not defined UV if exist "%USERPROFILE%\.local\bin\uv.exe" set "UV=%USERPROFILE%\.local\bin\uv.exe"
if defined UV (
  if not exist "%PY%" "%UV%" venv --python 3.11 .venv || goto fail
  "%UV%" pip install --python "%PY%" -r student\requirements.txt || goto fail
  goto run
)
if not exist "%PY%" py -3 -m venv .venv 2>nul || python -m venv .venv || goto fail
"%PY%" -m pip install -r student\requirements.txt || goto fail

:run
"%PY%" -X utf8 tournament\server.py %*
if errorlevel 1 pause
exit /b

:fail
echo.
echo   Could not set up Python. Install Python 3.10 or newer from https://www.python.org/downloads/ and try again.
echo   Python 환경을 만들지 못했습니다. 위 주소에서 Python 3.10 이상을 설치한 뒤 다시 실행해 주세요.
echo.
pause
exit /b 1
