@echo off
setlocal
set "EDGE=C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
if not exist "%EDGE%" set "EDGE=C:\Program Files\Microsoft\Edge\Application\msedge.exe"
if not exist "%EDGE%" (
  echo Microsoft Edge not found. Open the project in a supported browser.
  pause
  exit /b 1
)
start "" "%EDGE%" --user-data-dir="%~dp0..\.qa\manual-test-profile" --allow-file-access-from-files "%~dp0browser.html"
