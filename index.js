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
const DB_PATH = process.env.DB_PATH || './session.db';
const PAIRING_NUMBER = process.env.PAIRING_NUMBER || (setting.loginMethod === 'pairing' ? setting.botNumber : '');
const MAX_RECONNECT_DELAY_MS = 30_000;

let reconnectAttempt = 0;
let reconnectTimer = null;
let isShuttingDown = false;
let activeClient = null;

export async function startBot() {
  if (isShuttingDown) return;

  console.log(`[${SESSION_NAME}] Menghubungkan ke WhatsApp...`);

  const zapo = await import('zapo-js');
  const WaClient = zapo.WaClient || zapo.default?.WaClient;

  const sqlite = createSqliteStore({ path: DB_PATH });
  const store = zapo.createStore({ backend: sqlite });
  const client = new WaClient({ sessionId: SESSION_NAME, store });

  activeClient = client;

  let pairingRequested = false;
  const handleQrOrPairing = async (qr) => {
    if (PAIRING_NUMBER && !pairingRequested) {
      pairingRequested = true;
      try {
        const cleanNum = PAIRING_NUMBER.replace(/[^0-9]/g, '');
        const code = typeof client.auth?.requestPairingCode === 'function'
          ? await client.auth.requestPairingCode(cleanNum)
          : await client.requestPairingCode?.(cleanNum);
        console.log(`[${SESSION_NAME}] Pairing Code: ${code}`);
      } catch (err) {
        console.error(`[${SESSION_NAME}] Gagal meminta Pairing Code:`, err?.message || err);
      }
      return;
    }

    if (qr) {
      console.log(`[${SESSION_NAME}] Scan QR Code di bawah ini:`);
      qrcode.generate(qr, { small: true });
    }
  };

  client.on?.('qr', handleQrOrPairing);
  client.on?.('auth.qr', handleQrOrPairing);

  client.on?.('open', () => {
    reconnectAttempt = 0;
    console.log(`[${SESSION_NAME}] Berhasil terhubung!`);
  });

  client.on?.('close', (reason) => {
    console.warn(`[${SESSION_NAME}] Koneksi terputus:`, reason || 'unknown');
    scheduleReconnect();
  });

  const verifiedQuoted = setting.useVerifiedQuote
    ? {
        key: {
          fromMe: false,
          participant: '0@s.whatsapp.net',
          remoteJid: 'status@broadcast',
        },
        message: {
          conversation: `${setting.botName} ✓`,
        },
      }
    : undefined;

  const sendText = async (jid, text, options = {}) => {
    const content = { text, ...options };
    if (typeof client.sendMessage === 'function') {
      return await client.sendMessage(jid, content, verifiedQuoted ? { quoted: verifiedQuoted } : undefined);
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
      const ctx = { client, msg, args, prefix, chatId, sender, isOwner, reply, sendText, verifiedQuoted };

      if (cmd === 'menu' || cmd === 'help') return await handleMenu(ctx);
      if (cmd === 'ping') return await handlePing(ctx);
      if (cmd === 'listgc') return await handleListGc(ctx);
      if (cmd === 'jpm') return await handleJpm(ctx);
      if (cmd === 'pushkontak') return await handlePushkontak(ctx);
      if (cmd === 'swgc') return await handleSwgc(ctx);
      if (cmd === 'swch') return await handleSwch(ctx);
    } catch (err) {
      console.error(`[${SESSION_NAME}] Gagal memproses pesan:`, err?.message || err);
    }
  });

  if (typeof client.connect === 'function') {
    const connectPromise = client.connect();
    if (PAIRING_NUMBER) {
      setTimeout(() => {
        if (!pairingRequested) handleQrOrPairing(null);
      }, 3000);
    }
    await connectPromise;
  }
}

function scheduleReconnect() {
  if (isShuttingDown || reconnectTimer) return;

  reconnectAttempt += 1;
  const delay = Math.min(2000 * Math.pow(1.5, reconnectAttempt - 1), MAX_RECONNECT_DELAY_MS);
  console.log(`[${SESSION_NAME}] Mencoba reconnect ke-${reconnectAttempt} dalam ${Math.round(delay / 1000)} detik...`);

  reconnectTimer = setTimeout(async () => {
    reconnectTimer = null;
    try {
      await startBot();
    } catch (err) {
      console.error(`[${SESSION_NAME}] Reconnect gagal:`, err?.message || err);
      scheduleReconnect();
    }
  }, delay);
}

process.on('uncaughtException', (err) => {
  console.error(`[${SESSION_NAME}] Uncaught Exception:`, err?.stack || err);
});

process.on('unhandledRejection', (reason) => {
  console.error(`[${SESSION_NAME}] Unhandled Rejection:`, reason);
});

export async function shutdown(signal) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`[${SESSION_NAME}] Menerima sinyal ${signal}, menutup bot dengan aman...`);

  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }

  try {
    if (activeClient && typeof activeClient.disconnect === 'function') {
      await activeClient.disconnect();
    }
  } catch (err) {
    console.error(`[${SESSION_NAME}] Error saat disconnect:`, err?.message || err);
  }

  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

startBot().catch((err) => {
  console.error(`[${SESSION_NAME}] Gagal menjalankan bot:`, err?.message || err);
  scheduleReconnect();
});
