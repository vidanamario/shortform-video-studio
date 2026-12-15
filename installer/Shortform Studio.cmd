@echo off
rem Opens Shortform Studio with the Node.js that came with the installer. Nothing else needs installing.
title Shortform Studio
cd /d "%~dp0"
echo Shortform Studio is opening in your browser at http://localhost:4321
echo Keep this window open while you work. Close it to stop the studio.
echo.
"%~dp0node\node.exe" server\index.ts --prod --open || pause
