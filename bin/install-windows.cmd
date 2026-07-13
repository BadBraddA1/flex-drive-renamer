@echo off
REM Install flexdr on Windows (adds a shim next to this repo and prints PATH tip)
setlocal
set ROOT=%~dp0..
set SHIM=%LOCALAPPDATA%\flex-drive-renamer
mkdir "%SHIM%" 2>nul

echo @echo off> "%SHIM%\flexdr.cmd"
echo node "%ROOT%\src\cli.js" %%*>> "%SHIM%\flexdr.cmd"

echo @echo off> "%SHIM%\flexdrive.cmd"
echo node "%ROOT%\src\cli.js" %%*>> "%SHIM%\flexdrive.cmd"

echo.
echo Installed: %SHIM%\flexdr.cmd and flexdrive.cmd
echo.
echo Add this folder to your User PATH (one time):
echo   %SHIM%
echo.
echo PowerShell:
echo   setx PATH "%%PATH%%;%SHIM%"
echo.
echo Then open a new terminal and run:  flexdr --help
echo.
pause
