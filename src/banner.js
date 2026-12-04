const C = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  cyan: '\x1b[36m',
  magenta: '\x1b[35m',
  pink: '\x1b[95m',
  yellow: '\x1b[33m',
  green: '\x1b[32m',
  gray: '\x1b[90m',
};

export function printBanner({ botName = 'habibi-zapo', owner = '6285181576338' } = {}) {
  console.log('');
  console.log(`  ${C.pink}▄▀▀▀▄${C.reset}  ${C.bold}${C.cyan}[ ${botName.toUpperCase()} ]${C.reset}`);
  console.log(`  ${C.pink}█ ▀ █${C.reset}  ${C.gray}═══════════════${C.reset}`);
  console.log(`  ${C.pink}▀▄▄▄▀${C.reset}  ${C.magenta}DEV   ${C.reset} ${C.gray}»${C.reset} ${C.yellow}${owner}${C.reset}`);
  console.log(`         ${C.magenta}ENGINE${C.reset} ${C.gray}»${C.reset} ${C.green}zapo-js${C.reset}`);
  console.log('');
}
