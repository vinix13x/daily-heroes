#!/usr/bin/env bash
# Abre o Daily Heroes em tela cheia (modo quiosque), sem barras nem menus.
DIR="$(cd "$(dirname "$0")" && pwd)"
PAGINA="file://$DIR/daily-heroes.html"
PERFIL="$HOME/.config/daily-heroes-perfil"
for b in google-chrome google-chrome-stable chromium chromium-browser microsoft-edge; do
  if command -v "$b" >/dev/null 2>&1; then
    exec "$b" --kiosk --start-fullscreen --noerrdialogs --disable-session-crashed-bubble \
      --disable-infobars --no-first-run --disable-translate --user-data-dir="$PERFIL" "$PAGINA"
  fi
done
echo "Instale o Google Chrome ou o Chromium." >&2
exit 1
