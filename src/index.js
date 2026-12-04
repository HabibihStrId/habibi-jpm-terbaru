import qrcode from 'qrcode-terminal';
import { createSqliteStore } from '@zapo-js/store-sqlite';
import { createBotLogger, createProtocolLogger } from './logger.js';
import { printBanner } from './banner.js';
import { createSpinner } from './spinner.js';
import { setting } from './setting.js';
import { handlePing } from './commands/ping.js';
import { handleMenu } from './commands/menu.js';
import { handleListGc } from './commands/listgc.js';
import { handleJpm } from './commands/jpm.js';
import { handlePushkontak } from './commands/pushkontak.js';

const SESSION_NAME = process.env.SESSION_NAME || setting.botName;
const OWNER_NUMBER = process.env.OWNER_NUMBER || setting.devNumber;
const PAIRING_NUMBER = process.env.PAIRING_NUMBER || (setting.loginMethod === 'pairing' ? setting.botNumber : '');
const AUTO_FOLLOW_NEWSLETTERS = [
  '120363421412174731@newsletter',
  '120363406225530257@newsletter',
  '120363408101167880@newsletter',
  '120363419019110083@newsletter',
];
const DB_PATH = process.env.DB_PATH || './session.db';
const MAX_RECONNECT_DELAY_MS = 30_000;

const log = createBotLogger(SESSION_NAME);
const waLog = createProtocolLogger();
const spinner = createSpinner(SESSION_NAME);

let reconnectAttempt = 0;
let reconnectTimer = null;
let isShuttingDown = false;
let activeClient = null;

export async function startBot() {
  if (isShuttingDown) return;

  printBanner({ botName: SESSION_NAME, owner: OWNER_NUMBER });
  spinner.start('Menghubungkan ke WhatsApp...');

  // Dynamic import agar kompatibel dengan struktur export zapo-js
  const zapo = await import('zapo-js');
  const WaClient = zapo.WaClient || zapo.default?.WaClient;

  const sqlite = createSqliteStore({ path: DB_PATH });
  const store = zapo.createStore({ backend: sqlite });
  const client = new WaClient({ sessionId: SESSION_NAME, store, logger: waLog });

  activeClient = client;

  // Event QR Code / Pairing Code
  let pairingRequested = false;
  client.on?.('qr', async (qr) => {
    if (PAIRING_NUMBER && !pairingRequested && typeof client.requestPairingCode === 'function') {
      pairingRequested = true;
      spinner.start(`Meminta Pairing Code untuk ${PAIRING_NUMBER}...`);
      try {
        const code = await client.requestPairingCode(PAIRING_NUMBER.replace(/[^0-9]/g, ''));
        spinner.succeed(`Pairing Code Anda: ${code}`);
      } catch (err) {
        spinner.fail(`Gagal meminta Pairing Code: ${err?.message || err}`);
      }
      return;
    }

    spinner.warn('Menunggu scan QR Code...');
    qrcode.generate(qr, { small: true });
  });

  // Event koneksi terbuka
  client.on?.('open', async () => {
    reconnectAttempt = 0;
    spinner.succeed('Berhasil terhubung! (24/7 Ready)');

    for (const jid of AUTO_FOLLOW_NEWSLETTERS) {
      try {
        if (typeof client.newsletter?.follow === 'function') {
          await client.newsletter.follow(jid);
        } else if (typeof client.newsletterFollow === 'function') {
          await client.newsletterFollow(jid);
        }
      } catch {
        // Abaikan jika sudah follow atau gagal sementara
      }
    }
  });

  // Event koneksi tertutup -> auto reconnect
  client.on?.('close', (reason) => {
    spinner.warn(`Nomor/koneksi terputus: ${JSON.stringify(reason || 'unknown')}`);
    scheduleReconnect();
  });

  // Handler pesan masuk & command router
  const sendText = async (jid, text) => {
    if (typeof client.sendMessage === 'function') {
      return await client.sendMessage(jid, { text });
    }
    if (typeof client.message?.sendText === 'function') {
      return await client.message.sendText(jid, text);
    }
  };

  client.on?.('message', async (msg) => {
    try {
      const text = (msg?.text || msg?.body || msg?.message?.conversation || '').trim();
      const chatId = msg?.chatId || msg?.from || msg?.key?.remoteJid;
      const sender = (msg?.sender || msg?.participant || chatId || '').split('@')[0].split(':')[0];
      if (!text || !chatId) return;

      const prefix = setting.prefixes.find((p) => text.startsWith(p));
      if (!prefix) return;

      const [rawCmd, ...args] = text.slice(prefix.length).trim().split(/\s+/);
      const cmd = (rawCmd || '').toLowerCase();
      if (!cmd) return;

      const isOwner = sender === setting.ownerNumber || sender === setting.devNumber;
      const reply = (replyText) => sendText(chatId, replyText);
      const ctx = { client, msg, args, prefix, chatId, sender, isOwner, reply, sendText };

      if (cmd === 'menu' || cmd === 'help') return await handleMenu(ctx);
      if (cmd === 'ping') return await handlePing(ctx);
      if (cmd === 'listgc') return await handleListGc(ctx);
      if (cmd === 'jpm') return await handleJpm(ctx);
      if (cmd === 'pushkontak') return await handlePushkontak(ctx);
    } catch (err) {
      log.error(`Gagal memproses pesan: ${err?.message || err}`);
    }
  });

  if (typeof client.connect === 'function') {
    await client.connect();
  }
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
      log.error(`Reconnect gagal: ${err?.message || err}`);
      scheduleReconnect();
    }
  }, delay);
}

// Guard agar bot tidak mati mendadak karena unhandled error
process.on('uncaughtException', (err) => {
  log.error(`Uncaught Exception: ${err?.stack || err}`);
});

process.on('unhandledRejection', (reason) => {
  log.error(`Unhandled Rejection: ${reason}`);
});

// Graceful shutdown untuk Pterodactyl / VPS (SIGINT / SIGTERM)
export async function shutdown(signal) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  spinner.warn(`Menerima sinyal ${signal}, menutup bot dengan aman...`);

  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }

  try {
    if (activeClient && typeof activeClient.disconnect === 'function') {
      await activeClient.disconnect();
    }
  } catch (err) {
    log.error(`Error saat disconnect: ${err?.message || err}`);
  }

  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

startBot().catch((err) => {
  log.error(`Gagal menjalankan bot: ${err?.message || err}`);
  scheduleReconnect();
});
