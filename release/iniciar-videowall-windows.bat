@echo off
REM Abre o Daily Heroes em tela cheia (modo quiosque), sem barras nem menus.
REM Para iniciar junto com o Windows: copie um atalho deste arquivo para
REM   %APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup
set "PAGINA=%~dp0daily-heroes.html"
set "PERFIL=%LOCALAPPDATA%\DailyHeroes\perfil"
set "FLAGS=--kiosk --start-fullscreen --noerrdialogs --disable-session-crashed-bubble --disable-infobars --no-first-run --disable-translate --overscroll-history-navigation=0 --user-data-dir=%PERFIL%"

if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" (
  start "" "%ProgramFiles%\Google\Chrome\Application\chrome.exe" %FLAGS% "%PAGINA%"
  goto :eof
)
if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" (
  start "" "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" %FLAGS% "%PAGINA%"
  goto :eof
)
if exist "%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe" (
  start "" "%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe" %FLAGS% "%PAGINA%"
  goto :eof
)
start "" msedge %FLAGS% --edge-kiosk-type=fullscreen "%PAGINA%"
