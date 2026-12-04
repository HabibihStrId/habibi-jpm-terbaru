const FRAMES = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];
const C = {
  reset: '\x1b[0m',
  cyan: '\x1b[36m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  red: '\x1b[31m',
};

export function createSpinner(sessionName = 'habibi-zapo') {
  let timer = null;
  let idx = 0;
  let currentText = '';

  const clearLine = () => {
    if (process.stdout.isTTY) {
      process.stdout.write('\r\x1b[K');
    }
  };

  return {
    start(text) {
      this.stop();
      currentText = text;
      if (!process.stdout.isTTY) {
        console.log(`${C.cyan}⠋${C.reset} [${sessionName}] ${currentText}`);
        return;
      }
      timer = setInterval(() => {
        const frame = FRAMES[idx % FRAMES.length];
        idx += 1;
        process.stdout.write(`\r${C.cyan}${frame}${C.reset} [${sessionName}] ${currentText}`);
      }, 80);
    },
    succeed(text) {
      this.stop();
      console.log(`${C.green}✔${C.reset} [${sessionName}] ${text}`);
    },
    warn(text) {
      this.stop();
      console.log(`${C.yellow}⚠${C.reset} [${sessionName}] ${text}`);
    },
    fail(text) {
      this.stop();
      console.log(`${C.red}✖${C.reset} [${sessionName}] ${text}`);
    },
    stop() {
      if (timer) {
        clearInterval(timer);
        timer = null;
        clearLine();
      }
    },
  };
}
