@echo off
setlocal enabledelayedexpansion

REM ============================================================================
REM Sunbun Unified Dual-Server Launcher (Runs strictly inside this folder)
REM ONE shared Node/NestJS/DB engine serving TWO portals simultaneously:
REM   * Public Storefront Server -> http://localhost:3100
REM   * Dedicated Admin Server   -> http://localhost:3200
REM   * REST API (NestJS)        -> http://localhost:3100/api/v1
REM   * Swagger Docs             -> http://localhost:3100/api/docs
REM ============================================================================
cd /d "%~dp0"

echo.
echo ============================================================================
echo   SUNBUN SHARED-ENGINE SERVERS ^| Public (:3100) + Admin Panel (:3200)
echo ============================================================================
echo [Sunbun] Workspace: %CD%
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js is not installed or not in PATH.
  pause
  exit /b 1
)

if not exist ".env" (
  if exist ".env.example" (
    echo [Sunbun] .env not found. Creating .env from .env.example...
    copy /Y ".env.example" ".env" >nul
  )
)

if exist ".env" (
  echo [Sunbun] Initializing secrets & checking SQL database connectivity...
  node -e "const fs=require('fs'),c=require('crypto'),net=require('net');async function main(){let s=fs.readFileSync('.env','utf8'),dirty=false;const getVal=(k)=>((s.match(new RegExp('^'+k+'=(.*)$','m'))||[])[1]||'').trim();const setKv=(k,v)=>{const re=new RegExp('^'+k+'=.*$','m');if(re.test(s)){s=s.replace(re,k+'='+v);}else{s+='\n'+k+'='+v;}dirty=true;};const rep=(k,v)=>{const re=new RegExp('^'+k+'=.*CHANGE_ME.*$','m');if(re.test(s)){s=s.replace(re,k+'='+v);dirty=true;}};rep('DATA_ENCRYPTION_KEY',c.randomBytes(32).toString('hex'));rep('JWT_ACCESS_SECRET',c.randomBytes(48).toString('base64url'));rep('JWT_REFRESH_SECRET',c.randomBytes(48).toString('base64url'));rep('CSRF_SECRET',c.randomBytes(32).toString('base64url'));const checkPort=(host,port)=>new Promise((res)=>{const sock=net.createConnection({host,port,timeout:400});sock.once('connect',()=>{sock.destroy();res(true);});sock.once('error',()=>res(false));sock.once('timeout',()=>{sock.destroy();res(false);});});const dbUrl=getVal('DATABASE_URL');const nodeEnv=getVal('NODE_ENV')||'development';const isLocalSql=!dbUrl||dbUrl.includes('localhost')||dbUrl.includes('127.0.0.1');const portNum=dbUrl.startsWith('mysql://')?3306:5432;const sqlLive=isLocalSql?await checkPort('127.0.0.1',portNum):true;if(nodeEnv==='development'&&!sqlLive){if(getVal('ALLOW_LOCAL_SQLITE_FALLBACK')!=='true'){setKv('ALLOW_LOCAL_SQLITE_FALLBACK','true');}if(getVal('ALLOW_DEMO_SEED_CREDENTIALS')!=='true'){setKv('ALLOW_DEMO_SEED_CREDENTIALS','true');}if(!getVal('OWNER_ADMIN_EMAIL')){setKv('OWNER_ADMIN_EMAIL','manojkotwal37@gmail.com');}if(getVal('ADMIN_REQUIRE_2FA')!=='false'){setKv('ADMIN_REQUIRE_2FA','false');}if(!getVal('ADMIN_PORT')){setKv('ADMIN_PORT','3200');}if(!getVal('CORS_ALLOWED_ORIGINS').includes('3200')){setKv('CORS_ALLOWED_ORIGINS','http://localhost:3100,http://localhost:3200');}if(!getVal('SEED_CUSTOMER_EMAIL'))setKv('SEED_CUSTOMER_EMAIL','customer@sunbun.example');if(!getVal('SEED_CUSTOMER_PASSWORD'))setKv('SEED_CUSTOMER_PASSWORD','SunbunGlow!'+c.randomBytes(6).toString('hex'));}if(dirty){fs.writeFileSync('.env',s,'utf8');console.log('[Sunbun] Updated local .env configuration safely.');}if(getVal('ALLOW_LOCAL_SQLITE_FALLBACK')==='true'){console.log('[Sunbun] Local SQL server offline -> Persistent SQLite DB: apps\\api\\data\\sunbun.db');console.log('[Sunbun] Owner Admin Email :',getVal('OWNER_ADMIN_EMAIL')||getVal('SEED_ADMIN_EMAIL')||'(not set)');}else{console.log('[Sunbun] Using configured SQL database engine.');}}main();"
)

if not exist "node_modules" (
  echo [Sunbun] Installing workspace dependencies...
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
  echo [Sunbun] Building @sunbun/shared...
  call npm.cmd run build --workspace=@sunbun/shared
  if errorlevel 1 ( pause & exit /b 1 )

  if exist "apps\api\prisma\schema.prisma" (
    echo [Sunbun] Generating Prisma Client...
    call npm.cmd run prisma:generate --workspace=@sunbun/api
    if errorlevel 1 ( pause & exit /b 1 )
  )

  echo [Sunbun] Building Backend API (@sunbun/api) and Frontend Storefront (@sunbun/web)...
  call npm.cmd run build --workspace=@sunbun/api
  if errorlevel 1 ( pause & exit /b 1 )
  call npm.cmd run build --workspace=@sunbun/web
  if errorlevel 1 ( pause & exit /b 1 )
)

echo.
echo [Sunbun] Launching BOTH Servers Connected to Shared Live Database...
echo [Sunbun] Public Storefront Server : http://localhost:3100
echo [Sunbun] Dedicated Admin Server   : http://localhost:3200
echo [Sunbun] Backend REST API         : http://localhost:3100/api/v1
echo [Sunbun] Swagger API Docs         : http://localhost:3100/api/docs
echo [Sunbun] Press Ctrl+C to stop both servers.
echo.
node apps\api\dist\unified-server.js
if errorlevel 1 (
  echo [ERROR] Server exited unexpectedly. Check the terminal logs above.
  pause
  exit /b 1
)

endlocal
