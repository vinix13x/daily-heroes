// Copies the single-file build to release/daily-heroes.html, next to the kiosk launchers.
import fs from 'node:fs';
fs.mkdirSync('release', { recursive: true });
fs.copyFileSync('dist/index.html', 'release/daily-heroes.html');
console.log('release/daily-heroes.html pronto');
