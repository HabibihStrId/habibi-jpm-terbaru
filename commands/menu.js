import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { setting } from '../setting.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MENU_IMAGE_PATH = path.resolve(__dirname, '../assets/menu.jpg');

export async function handleMenu({ client, chatId, reply, prefix, verifiedQuote }) {
  const p = prefix || setting.prefixes[0];
  const text = [
    `*${setting.botName}*`,
    `Owner: ${setting.ownerNumber}`,
    `Dev: ${setting.devNumber}`,
    `Prefix: ${setting.prefixes.join('  ')}`,
    '',
    '*DAFTAR MENU*',
    `• ${p}menu — Menampilkan daftar menu`,
    `• ${p}ping — Cek respon, RAM, Disk, OS & Uptime`,
    `• ${p}listgc — Lihat daftar grup (Owner)`,
    `• ${p}jpm <teks> — Broadcast ke semua grup (Owner)`,
    `• ${p}pushkontak <id_gc>|<teks> — Kirim pesan ke anggota grup (Owner)`,
    `• ${p}swgc <id_gc>|<teks> — Kirim Status Grup (Owner)`,
    `• ${p}swch <teks> — Kirim pesan ke Saluran (Owner)`,
  ].join('\n');

  if (fs.existsSync(MENU_IMAGE_PATH)) {
    try {
      const image = fs.readFileSync(MENU_IMAGE_PATH);
      return await client.message.send(
        chatId,
        {
          type: 'image',
          media: image,
          mimetype: 'image/jpeg',
          caption: text,
        },
        verifiedQuote ? { quote: verifiedQuote } : undefined
      );
    } catch {
      // Fallback ke teks biasa jika gagal kirim gambar
    }
  }

  await reply(text);
}
