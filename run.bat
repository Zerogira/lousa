@echo off
setlocal EnableExtensions EnableDelayedExpansion
title Lousa
cd /d "%~dp0"

rem ---------------------------------------------------------------------------
rem  Lousa: sobe o servico completo.
rem
rem  Uso:  run.bat [porta] [--check]
rem    porta    porta inicial. Se estiver em uso, tenta a seguinte (+1, +2...).
rem    --check  so confere tudo (Node, Yarn, dependencias e porta) e sai,
rem             sem subir o servidor.
rem
rem  O que ele faz:
rem    0. se o fnm estiver instalado, usa nesta janela o Node do .nvmrc
rem       (hoje 22; instala com o fnm na primeira vez). Sem fnm, usa o Node
rem       do sistema. Nada muda fora desta janela.
rem    1. confere o Node.js
rem    2. confere o Yarn (instala com npm se faltar)
rem    3. instala as dependencias so quando mudaram (yarn.lock ou package.json)
rem    4. escolhe a porta livre e sobe a Lousa
rem
rem  Este arquivo so tem letras sem acento de proposito: o cmd do Windows
rem  mistura caracteres acentuados conforme a pagina de codigo.
rem ---------------------------------------------------------------------------

set "PORTA_INICIAL=3737"
set "TENTATIVAS=20"
set "SO_CONFERIR=0"
set "AJUDA=%~dp0scripts\lousa\run-helper.ps1"
set "PS=powershell -NoProfile -ExecutionPolicy Bypass -File"

:args
if "%~1"=="" goto args_fim
if /i "%~1"=="--check" (
  set "SO_CONFERIR=1"
) else (
  echo %~1| findstr /r "^[0-9][0-9]*$" >nul && set "PORTA_INICIAL=%~1"
)
shift
goto args
:args_fim

set /a PORTA_FIM=PORTA_INICIAL+TENTATIVAS-1

echo.
echo ==== Lousa ====
echo.

rem ---- 0. Node do projeto pelo fnm -----------------------------------------
rem  Se houver fnm, poe a pasta do Node do .nvmrc no inicio do PATH desta
rem  janela, e node, yarn e vite passam a usar essa versao.
set "NODE_PROJETO="
if exist ".nvmrc" for /f "usebackq tokens=1 delims=v " %%v in (".nvmrc") do set "NODE_PROJETO=%%v"
set "FNM="
where fnm >nul 2>&1 && set "FNM=fnm"
if not defined FNM if exist "%LOCALAPPDATA%\Microsoft\WinGet\Links\fnm.exe" set "FNM=%LOCALAPPDATA%\Microsoft\WinGet\Links\fnm.exe"
if not defined NODE_PROJETO goto fnm_fim
if not defined FNM goto fnm_fim
"!FNM!" exec --using=!NODE_PROJETO! -- node -v >nul 2>&1
if errorlevel 1 (
  if "%SO_CONFERIR%"=="1" (
    echo O fnm esta instalado, mas sem o Node !NODE_PROJETO!. Sem --check, eu instalaria agora.
    goto fnm_fim
  )
  echo Instalando o Node !NODE_PROJETO! com o fnm ^(so na primeira vez^)...
  call "!FNM!" install !NODE_PROJETO!
)
set "NODE_DIR="
for /f "delims=" %%d in ('call "!FNM!" exec --using^=!NODE_PROJETO! -- node -p process.execPath 2^>nul') do set "NODE_DIR=%%~dpd"
if defined NODE_DIR (
  set "PATH=!NODE_DIR!;!PATH!"
  echo Usando o Node !NODE_PROJETO! do fnm ^(definido no .nvmrc^).
) else (
  echo AVISO: o fnm nao conseguiu usar o Node !NODE_PROJETO!. Sigo com o Node do sistema.
)
:fnm_fim

rem ---- 1. Node.js -----------------------------------------------------------
echo [1/4] Conferindo o Node.js...
where node >nul 2>&1
if errorlevel 1 (
  echo.
  echo ERRO: o Node.js nao foi encontrado.
  echo Instale a versao LTS em https://nodejs.org e rode este arquivo de novo.
  goto erro
)
set "NODE_MAJOR="
for /f "tokens=1 delims=v." %%v in ('node -v') do set "NODE_MAJOR=%%v"
set "YARN_EXTRA="
if not defined NODE_MAJOR (
  echo AVISO: nao consegui ler a versao do Node. Seguindo mesmo assim.
) else (
  if !NODE_MAJOR! LSS 18 (
    echo.
    echo ERRO: o Node.js esta na versao !NODE_MAJOR! e a Lousa precisa da 18 ou mais nova.
    echo Atualize em https://nodejs.org e rode este arquivo de novo.
    goto erro
  )
  if !NODE_MAJOR! GTR 22 (
    echo AVISO: o projeto foi testado com Node 18 a 22 e voce esta com a !NODE_MAJOR!.
    echo        Vou seguir; se algo falhar, instale o Node 22 LTS.
    set "YARN_EXTRA=--ignore-engines"
  )
)

rem ---- 2. Yarn --------------------------------------------------------------
echo [2/4] Conferindo o Yarn...
where yarn >nul 2>&1
if errorlevel 1 (
  if "%SO_CONFERIR%"=="1" (
    echo O Yarn nao esta instalado. Sem --check, eu instalaria agora com: npm install -g yarn
    goto yarn_fim
  )
  echo O Yarn nao esta instalado. Instalando com o npm...
  call npm install -g yarn
  if errorlevel 1 (
    echo.
    echo ERRO: nao consegui instalar o Yarn. Rode "npm install -g yarn" na mao.
    goto erro
  )
  where yarn >nul 2>&1
  if errorlevel 1 (
    echo.
    echo ERRO: o Yarn foi instalado mas nao aparece no PATH.
    echo Feche esta janela, abra de novo e rode este arquivo outra vez.
    goto erro
  )
)
:yarn_fim

rem ---- 3. Dependencias ------------------------------------------------------
echo [3/4] Conferindo as dependencias...
set "HASH_ATUAL="
for /f %%h in ('%PS% "%AJUDA%" hash') do set "HASH_ATUAL=%%h"
set "HASH_SALVO="
if exist "node_modules\.lousa-deps" set /p HASH_SALVO=<"node_modules\.lousa-deps"

set "PRECISA_INSTALAR=0"
if not exist "node_modules" set "PRECISA_INSTALAR=1"
if not defined HASH_ATUAL set "PRECISA_INSTALAR=1"
if not "!HASH_ATUAL!"=="!HASH_SALVO!" set "PRECISA_INSTALAR=1"

if "!PRECISA_INSTALAR!"=="0" (
  echo Dependencias em dia.
  goto deps_fim
)

if "%SO_CONFERIR%"=="1" (
  echo Dependencias novas ou faltando. Sem --check, eu instalaria agora.
  goto deps_fim
)

echo Instalando as dependencias. Na primeira vez pode levar alguns minutos...
call yarn install --frozen-lockfile %YARN_EXTRA%
if errorlevel 1 (
  echo.
  echo Falhou com --frozen-lockfile. Tentando a instalacao normal...
  call yarn install %YARN_EXTRA%
  if errorlevel 1 (
    echo.
    echo ERRO: nao consegui instalar as dependencias. Veja a mensagem acima.
    goto erro
  )
)
if defined HASH_ATUAL >"node_modules\.lousa-deps" echo !HASH_ATUAL!
:deps_fim

rem ---- 4. Porta -------------------------------------------------------------
echo [4/4] Escolhendo a porta...
set "PORTA="
for /f %%p in ('%PS% "%AJUDA%" porta -Inicio %PORTA_INICIAL% -Tentativas %TENTATIVAS%') do set "PORTA=%%p"
if not defined PORTA (
  echo.
  echo ERRO: nenhuma porta livre entre %PORTA_INICIAL% e %PORTA_FIM%.
  echo Feche algum programa que esteja usando essas portas ou escolha outra:
  echo     run.bat 5000
  goto erro
)
if not "!PORTA!"=="%PORTA_INICIAL%" (
  echo A porta %PORTA_INICIAL% ja esta em uso. Usando a porta !PORTA!.
) else (
  echo Porta !PORTA! livre.
)

if "%SO_CONFERIR%"=="1" (
  echo.
  echo Tudo certo. A Lousa subiria em http://localhost:!PORTA!
  goto fim
)

rem ---- Subir ----------------------------------------------------------------
echo.
echo Subindo a Lousa em http://localhost:!PORTA!
echo O navegador abre sozinho. Para parar, feche esta janela ou aperte Ctrl+C.
echo.
set "VITE_APP_PORT=!PORTA!"
call yarn %YARN_EXTRA% --cwd excalidraw-app vite --port !PORTA! --strictPort
if errorlevel 1 goto erro
goto fim

:erro
echo.
echo A Lousa nao subiu. Veja a mensagem acima.
pause
endlocal
exit /b 1

:fim
endlocal
exit /b 0
