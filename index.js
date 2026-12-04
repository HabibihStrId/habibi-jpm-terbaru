import fs from 'fs';
import path from 'path';
import qrcode from 'qrcode-terminal';
import { createSqliteStore } from '@zapo-js/store-sqlite';
import { setting } from './setting.js';
import { handlePing } from './commands/ping.js';
import { handleMenu } from './commands/menu.js';
import { handleListGc } from './commands/listgc.js';
import { handleJpm } from './commands/jpm.js';
import { handlePushkontak } from './commands/pushkontak.js';
import { handleSwgc } from './commands/swgc.js';
import { handleSwch } from './commands/swch.js';

const SESSION_NAME = process.env.SESSION_NAME || setting.botName;
const SESSIONS_DIR = path.resolve(process.env.SESSIONS_DIR || './sessions');
const DB_PATH = process.env.DB_PATH || path.join(SESSIONS_DIR, 'session.db');
const PAIRING_NUMBER = process.env.PAIRING_NUMBER || (setting.loginMethod === 'pairing' ? setting.botNumber : '');
const MAX_RECONNECT_DELAY_MS = 30_000;

const C = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  cyan: '\x1b[36m',
  magenta: '\x1b[35m',
  pink: '\x1b[95m',
  yellow: '\x1b[33m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  gray: '\x1b[90m',
};

function ts() {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

const log = {
  info: (msg) => console.log(`${C.gray}[${ts()}]${C.reset} ${C.cyan}INFO${C.reset}  ${msg}`),
  ok: (msg) => console.log(`${C.gray}[${ts()}]${C.reset} ${C.green}✔${C.reset}     ${msg}`),
  warn: (msg) => console.log(`${C.gray}[${ts()}]${C.reset} ${C.yellow}⚠${C.reset}     ${msg}`),
  err: (msg) => console.error(`${C.gray}[${ts()}]${C.reset} ${C.red}✖${C.reset}     ${msg}`),
};

function printBanner() {
  console.log('');
  console.log(`  ${C.pink}▄▀▀▀▄${C.reset}  ${C.bold}${C.cyan}[ ${SESSION_NAME.toUpperCase()} ]${C.reset}`);
  console.log(`  ${C.pink}█ ▀ █${C.reset}  ${C.gray}═══════════════${C.reset}`);
  console.log(`  ${C.pink}▀▄▄▄▀${C.reset}  ${C.magenta}DEV   ${C.reset} ${C.gray}»${C.reset} ${C.yellow}${setting.devNumber}${C.reset}`);
  console.log(`         ${C.magenta}ENGINE${C.reset} ${C.gray}»${C.reset} ${C.green}zapo-js${C.reset}`);
  console.log('');
}

let reconnectAttempt = 0;
let reconnectTimer = null;
let isShuttingDown = false;
let activeClient = null;
let activeStore = null;

export async function startBot() {
  if (isShuttingDown) return;

  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  printBanner();
  log.info('Menghubungkan ke WhatsApp...');

  const zapo = await import('zapo-js');
  const WaClient = zapo.WaClient || zapo.default?.WaClient;
  const waLogger = new zapo.ConsoleLogger('error');

  const sqlite = createSqliteStore({ path: DB_PATH });
  const store = zapo.createStore({
    backends: { sqlite },
    providers: {
      auth: 'sqlite',
      signal: 'sqlite',
      preKey: 'sqlite',
      session: 'sqlite',
      identity: 'sqlite',
      senderKey: 'sqlite',
      appState: 'sqlite',
      messages: 'none',
      threads: 'none',
      contacts: 'none',
      privacyToken: 'sqlite',
    },
  });
  activeStore = store;

  const client = new WaClient({ sessionId: 'default', store }, waLogger);
  activeClient = client;

  const usePairing = Boolean(PAIRING_NUMBER && !PAIRING_NUMBER.includes('xxxxxx'));
  let pairingRequested = false;

  if (usePairing) {
    const requestCode = async () => {
      if (pairingRequested) return;
      pairingRequested = true;
      try {
        const cleanNum = PAIRING_NUMBER.replace(/[^0-9]/g, '');
        log.info(`Meminta Pairing Code untuk ${cleanNum}...`);
        await client.auth.requestPairingCode(cleanNum);
      } catch (err) {
        log.err(`Gagal meminta Pairing Code: ${err?.message || err}`);
      }
    };

    client.once('auth_qr', requestCode);
    client.once('auth_pairing_required', requestCode);
    client.on('auth_pairing_code', ({ code }) => {
      console.log(`\n  ${C.bold}${C.green}PAIRING CODE » ${C.yellow}${code}${C.reset}\n`);
    });
  } else {
    client.on('auth_qr', ({ qr }) => {
      log.warn('Scan QR Code di bawah ini:');
      qrcode.generate(qr, { small: true });
    });
  }

  client.on('auth_paired', ({ credentials }) => {
    log.ok(`Berhasil login sebagai: ${credentials?.meJid || 'unknown'}`);
  });

  client.on('connection', ({ status, reason }) => {
    if (status === 'open') {
      reconnectAttempt = 0;
      log.ok('Berhasil terhubung dan siap 24/7!');
    } else if (status === 'close') {
      log.warn(`Nomor/koneksi terputus: ${reason || 'unknown'}`);
      scheduleReconnect();
    }
  });

  const verifiedQuote = setting.useVerifiedQuote
    ? {
        key: {
          id: '3EB0HABIBIZAPO0001',
          fromMe: false,
          participant: '0@s.whatsapp.net',
          remoteJid: 'status@broadcast',
        },
        message: {
          conversation: `${setting.botName} ✓`,
        },
      }
    : undefined;

  const sendText = async (jid, text) => {
    return await client.message.send(
      jid,
      { type: 'text', text },
      verifiedQuote ? { quote: verifiedQuote } : undefined
    );
  };

  client.on('message', async (event) => {
    try {
      const msg = event?.message;
      const key = event?.key;
      const chatId = key?.remoteJid;
      if (!msg || !chatId) return;

      const text = (
        msg.conversation ||
        msg.extendedTextMessage?.text ||
        msg.imageMessage?.caption ||
        msg.videoMessage?.caption ||
        ''
      ).trim();
      if (!text) return;

      const rawSender = key.participantAlt || key.participant || key.remoteJidAlt || chatId;
      const sender = rawSender.split('@')[0].split(':')[0];

      const prefix = setting.prefixes.find((p) => text.startsWith(p));
      if (!prefix) return;

      const [rawCmd, ...args] = text.slice(prefix.length).trim().split(/\s+/);
      const cmd = (rawCmd || '').toLowerCase();
      if (!cmd) return;

      const isOwner = key.fromMe || sender === setting.ownerNumber || sender === setting.devNumber;
      const reply = (replyText) => sendText(chatId, replyText);
      const ctx = { client, event, msg, args, prefix, chatId, sender, isOwner, reply, sendText, verifiedQuote };

      log.info(`Command ${prefix}${cmd} dari ${sender}`);

      if (cmd === 'menu' || cmd === 'help') return await handleMenu(ctx);
      if (cmd === 'ping') return await handlePing(ctx);
      if (cmd === 'listgc') return await handleListGc(ctx);
      if (cmd === 'jpm') return await handleJpm(ctx);
      if (cmd === 'pushkontak') return await handlePushkontak(ctx);
      if (cmd === 'swgc') return await handleSwgc(ctx);
      if (cmd === 'swch') return await handleSwch(ctx);
    } catch (err) {
      log.err(`Gagal memproses pesan: ${err?.message || err}`);
    }
  });

  await client.connect();
}

function scheduleReconnect() {
  if (isShuttingDown || reconnectTimer) return;

  reconnectAttempt += 1;
  const delay = Math.min(2000 * Math.pow(1.5, reconnectAttempt - 1), MAX_RECONNECT_DELAY_MS);
  log.info(`Mencoba reconnect ke-${reconnectAttempt} dalam ${Math.round(delay / 1000)} detik...`);

  reconnectTimer = setTimeout(async () => {
    reconnectTimer = null;
    try {
      await startBot();
    } catch (err) {
      log.err(`Reconnect gagal: ${err?.message || err}`);
      scheduleReconnect();
    }
  }, delay);
}

process.on('uncaughtException', (err) => {
  log.err(`Uncaught Exception: ${err?.stack || err}`);
});

process.on('unhandledRejection', (reason) => {
  log.err(`Unhandled Rejection: ${reason}`);
});

export async function shutdown(signal) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  log.warn(`Menerima sinyal ${signal}, menutup bot dengan aman...`);

  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }

  try {
    if (activeClient && typeof activeClient.disconnect === 'function') {
      await activeClient.disconnect();
    }
    if (activeStore && typeof activeStore.destroy === 'function') {
      await activeStore.destroy();
    }
  } catch (err) {
    log.err(`Error saat disconnect: ${err?.message || err}`);
  }

  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

startBot().catch((err) => {
  log.err(`Gagal menjalankan bot: ${err?.message || err}`);
  scheduleReconnect();
});
