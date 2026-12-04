import { setting } from '../setting.js';

export async function handleMenu({ reply, prefix }) {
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
  ].join('\n');

  await reply(text);
}
