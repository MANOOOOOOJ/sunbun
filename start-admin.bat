@echo off
setlocal enabledelayedexpansion

REM ============================================================================
REM Sunbun Dedicated Admin Panel Launcher (:3200)
REM Double-click this file anytime to open the Admin Panel at http://localhost:3200
REM ============================================================================
cd /d "%~dp0"

echo.
echo ============================================================================
echo   SUNBUN DEDICATED ADMIN PANEL  ^|  http://localhost:3200
echo ============================================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js is not installed or not in PATH.
  pause
  exit /b 1
)

REM Check if Admin Server (:3200) is already running -> open immediately in browser
node -e "const http=require('http');const req=http.get('http://127.0.0.1:3200/api/v1/health',{timeout:700},res=>process.exit(res.statusCode===200?0:1));req.on('error',()=>process.exit(1));req.on('timeout',()=>{req.destroy();process.exit(1);});"
if not errorlevel 1 (
  echo [Sunbun Admin] Server is already running! Opening http://localhost:3200 ...
  start "" "http://localhost:3200"
  exit /b 0
)

if not exist ".env" (
  if exist ".env.example" (
    copy /Y ".env.example" ".env" >nul
  )
)

if exist ".env" (
  node -e "const fs=require('fs'),c=require('crypto'),net=require('net');async function main(){let s=fs.readFileSync('.env','utf8'),dirty=false;const getVal=(k)=>((s.match(new RegExp('^'+k+'=(.*)$','m'))||[])[1]||'').trim();const setKv=(k,v)=>{const re=new RegExp('^'+k+'=.*$','m');if(re.test(s)){s=s.replace(re,k+'='+v);}else{s+='\n'+k+'='+v;}dirty=true;};const rep=(k,v)=>{const re=new RegExp('^'+k+'=.*CHANGE_ME.*$','m');if(re.test(s)){s=s.replace(re,k+'='+v);dirty=true;}};rep('DATA_ENCRYPTION_KEY',c.randomBytes(32).toString('hex'));rep('JWT_ACCESS_SECRET',c.randomBytes(48).toString('base64url'));rep('JWT_REFRESH_SECRET',c.randomBytes(48).toString('base64url'));rep('CSRF_SECRET',c.randomBytes(32).toString('base64url'));const checkPort=(host,port)=>new Promise((res)=>{const sock=net.createConnection({host,port,timeout:400});sock.once('connect',()=>{sock.destroy();res(true);});sock.once('error',()=>res(false));sock.once('timeout',()=>{sock.destroy();res(false);});});const dbUrl=getVal('DATABASE_URL');const nodeEnv=getVal('NODE_ENV')||'development';const isLocalSql=!dbUrl||dbUrl.includes('localhost')||dbUrl.includes('127.0.0.1');const portNum=dbUrl.startsWith('mysql://')?3306:5432;const sqlLive=isLocalSql?await checkPort('127.0.0.1',portNum):true;if(nodeEnv==='development'&&!sqlLive){if(getVal('ALLOW_LOCAL_SQLITE_FALLBACK')!=='true'){setKv('ALLOW_LOCAL_SQLITE_FALLBACK','true');}if(!getVal('OWNER_ADMIN_EMAIL')){setKv('OWNER_ADMIN_EMAIL','manojkotwal37@gmail.com');}if(getVal('ADMIN_REQUIRE_2FA')!=='false'){setKv('ADMIN_REQUIRE_2FA','false');}if(!getVal('ADMIN_PORT')){setKv('ADMIN_PORT','3200');}if(!getVal('CORS_ALLOWED_ORIGINS').includes('3200')){setKv('CORS_ALLOWED_ORIGINS','http://localhost:3100,http://localhost:3200');}if(!getVal('SEED_CUSTOMER_EMAIL'))setKv('SEED_CUSTOMER_EMAIL','customer@sunbun.example');if(!getVal('SEED_CUSTOMER_PASSWORD'))setKv('SEED_CUSTOMER_PASSWORD','SunbunGlow!'+c.randomBytes(6).toString('hex'));}if(dirty){fs.writeFileSync('.env',s,'utf8');}}main();"
)

if not exist "node_modules" (
  echo [Sunbun Admin] Installing dependencies...
  call npm.cmd install
  if errorlevel 1 (
    echo [ERROR] npm install failed.
    pause
    exit /b 1
  )
)

set "NEED_BUILD=0"
if "%~1"=="--rebuild" set "NEED_BUILD=1"
if not exist "apps\api\dist\unified-server.js" set "NEED_BUILD=1"
if not exist "apps\web\.next\BUILD_ID" set "NEED_BUILD=1"

if "%NEED_BUILD%"=="1" (
  echo [Sunbun Admin] Building workspace packages...
  call npm.cmd run build --workspace=@sunbun/shared
  if errorlevel 1 ( pause & exit /b 1 )
  call npm.cmd run prisma:generate --workspace=@sunbun/api
  if errorlevel 1 ( pause & exit /b 1 )
  call npm.cmd run build --workspace=@sunbun/api
  if errorlevel 1 ( pause & exit /b 1 )
  call npm.cmd run build --workspace=@sunbun/web
  if errorlevel 1 ( pause & exit /b 1 )
)

echo [Sunbun Admin] Starting Sunbun Server (Public :3100 + Admin Panel :3200)...
start "Sunbun Server (Public :3100 + Admin :3200)" /D "%CD%" cmd /k "node apps\api\dist\unified-server.js"

echo [Sunbun Admin] Waiting for Admin Panel to come online...
node -e "const http=require('http');const deadline=Date.now()+40000;function poll(){if(Date.now()>deadline){console.log('[WARN] Still starting — open http://localhost:3200 in browser shortly.');process.exit(0);}const req=http.get('http://127.0.0.1:3200/api/v1/health',{timeout:1000},res=>{if(res.statusCode===200){process.exit(0);}setTimeout(poll,500);});req.on('error',()=>setTimeout(poll,500));req.on('timeout',()=>{req.destroy();setTimeout(poll,500);});}poll();"

echo [Sunbun Admin] Opening http://localhost:3200 in your browser...
start "" "http://localhost:3200"

echo.
echo   * Admin Panel  : http://localhost:3200
echo   * Public Store : http://localhost:3100
echo   (Close the server window when you want to shut down Sunbun.)
echo.
endlocal
