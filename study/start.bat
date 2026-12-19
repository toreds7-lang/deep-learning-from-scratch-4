@echo off
chcp 65001 >nul
title RL Study
cd /d "%~dp0.."
set "CHECK=import sys; sys.exit(sys.version_info < (3, 10))"

py -3 -c "%CHECK%" >nul 2>nul
if not errorlevel 1 set "RUN=py -3" & goto run
python -c "%CHECK%" >nul 2>nul
if not errorlevel 1 set "RUN=python" & goto run
for /d %%D in ("%LOCALAPPDATA%\Programs\Python\Python3*") do (
  "%%D\python.exe" -c "%CHECK%" >nul 2>nul && set RUN="%%D\python.exe"
)
if defined RUN goto run
where uv >nul 2>nul
if not errorlevel 1 set "RUN=uv run --no-project --python 3.11" & goto run
if exist "%USERPROFILE%\.local\bin\uv.exe" set RUN="%USERPROFILE%\.local\bin\uv.exe" run --no-project --python 3.11& goto run

echo.
echo   Python 3.10 or newer was not found.
echo   Install it from https://www.python.org/downloads/ and run this file again.
echo.
echo   Python 3.10 이상을 찾지 못했습니다. 위 주소에서 설치한 뒤 다시 실행해 주세요.
echo.
pause
exit /b 1

:run
%RUN% study\server.py %*
if errorlevel 1 pause
