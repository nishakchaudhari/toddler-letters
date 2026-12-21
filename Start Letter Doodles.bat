@echo off
rem Double-click to start Letter Doodles for a phone or iPad on this Wi-Fi.
cd /d "%~dp0"
where py >nul 2>nul && (py -3 tools\serve.py & goto :eof)
where python >nul 2>nul && (python tools\serve.py & goto :eof)
echo Python 3 is needed. Install it from https://www.python.org/downloads/ and double-click this file again.
pause
