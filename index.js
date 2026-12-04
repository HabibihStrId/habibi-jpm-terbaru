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

  const usePairing = Boolean(PAIRING_NUMBER && !PAIRING_NUMBER.includes('xxxxxx'));
  let pairingRequested = false;

  if (usePairing) {
    const requestCode = async () => {
      if (pairingRequested) return;
      pairingRequested = true;
      try {
        const cleanNum = PAIRING_NUMBER.replace(/[^0-9]/g, '');
        console.log(`[${SESSION_NAME}] Meminta Pairing Code untuk ${cleanNum}...`);
        await client.auth.requestPairingCode(cleanNum);
      } catch (err) {
        console.error(`[${SESSION_NAME}] Gagal meminta Pairing Code:`, err?.message || err);
      }
    };

    client.once('auth_qr', requestCode);
    client.once('auth_pairing_required', requestCode);
    client.on('auth_pairing_code', ({ code }) => {
      console.log(`\n[${SESSION_NAME}] PAIRING CODE: ${code}\n`);
    });
  } else {
    client.on('auth_qr', ({ qr }) => {
      console.log(`[${SESSION_NAME}] Scan QR Code di bawah ini:`);
      qrcode.generate(qr, { small: true });
    });
  }

  client.on('auth_paired', ({ credentials }) => {
    console.log(`[${SESSION_NAME}] Berhasil paired sebagai: ${credentials?.meJid || 'unknown'}`);
  });

  client.on('connection', ({ status, reason }) => {
    if (status === 'open') {
      reconnectAttempt = 0;
      console.log(`[${SESSION_NAME}] Berhasil terhubung dan siap 24/7!`);
    } else if (status === 'close') {
      console.warn(`[${SESSION_NAME}] Koneksi terputus:`, reason || 'unknown');
      scheduleReconnect();
    }
  });

  const verifiedContextInfo = setting.useVerifiedQuote
    ? {
        stanzaId: '3EB0HABIBIZAPO0001',
        participant: '0@s.whatsapp.net',
        remoteJid: 'status@broadcast',
        quotedMessage: {
          conversation: `${setting.botName} ✓`,
        },
      }
    : undefined;

  const sendText = async (jid, text) => {
    return await client.message.send(jid, {
      type: 'text',
      text,
      ...(verifiedContextInfo ? { contextInfo: verifiedContextInfo } : {}),
    });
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

      const rawSender = key.participantAlt || key.participant || chatId;
      const sender = rawSender.split('@')[0].split(':')[0];

      const prefix = setting.prefixes.find((p) => text.startsWith(p));
      if (!prefix) return;

      const [rawCmd, ...args] = text.slice(prefix.length).trim().split(/\s+/);
      const cmd = (rawCmd || '').toLowerCase();
      if (!cmd) return;

      const isOwner = key.fromMe || sender === setting.ownerNumber || sender === setting.devNumber;
      const reply = (replyText) => sendText(chatId, replyText);
      const ctx = { client, event, msg, args, prefix, chatId, sender, isOwner, reply, sendText, verifiedContextInfo };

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

  await client.connect();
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
