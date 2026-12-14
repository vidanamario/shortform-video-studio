@echo off
rem Shortform Studio for Windows: double-click to install the free tools (first time only) and open the app.
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 goto nonode
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||(a===22&&b>=18)?0:1)"
if errorlevel 1 goto nonode
if exist node_modules goto run
echo First run: installing the free tools. This takes a few minutes...
call npm install
if errorlevel 1 goto failed
call npx remotion browser ensure
if errorlevel 1 goto failed
:run
call npm run build
if errorlevel 1 goto failed
echo.
echo Shortform Studio is opening in your browser at http://localhost:4321
echo Keep this window open while you work. Close it to stop the app.
node server/index.ts --prod --open
pause
exit /b 0
:nonode
echo Shortform Studio needs Node.js 22.18 or newer. It is free.
echo Install the LTS version from the page that is opening, then double-click start.bat again.
start "" https://nodejs.org/en/download
pause
exit /b 1
:failed
echo Something went wrong above. Check your internet connection and double-click start.bat again.
pause
exit /b 1
