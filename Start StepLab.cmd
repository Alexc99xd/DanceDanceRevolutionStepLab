@echo off
cd /d "%~dp0"
if not exist node_modules\vite\bin\vite.js (
  call npm ci
  if errorlevel 1 exit /b 1
)
node -e "require('http').get('http://127.0.0.1:5173/',r=>{let s='';r.on('data',d=>s+=d);r.on('end',()=>process.exit(s.includes('StepLab')?0:1))}).on('error',()=>process.exit(1))"
if not errorlevel 1 (
  start "" "http://127.0.0.1:5173/"
  exit /b 0
)
call npm start -- --open
