import { setting } from '../setting.js';
import { getJoinedGroups } from './listgc.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function handleJpm({ client, args, reply, sendText, isOwner }) {
  if (!isOwner) return reply('Perintah ini khusus Owner/Dev.');

  const message = args.join(' ').trim();
  if (!message) {
    return reply('Format salah. Contoh: `.jpm Halo semua!`');
  }

  const groups = await getJoinedGroups(client);
  if (!groups.length) {
    return reply('Tidak ada grup yang ditemukan.');
  }

  await reply(`Memulai JPM ke *${groups.length}* grup...`);

  let success = 0;
  let failed = 0;
  for (const g of groups) {
    const jid = g.id || g.jid;
    if (!jid) continue;
    try {
      await sendText(jid, message);
      success += 1;
    } catch {
      failed += 1;
    }
    await sleep(setting.jpmDelayMs);
  }

  await reply(`JPM selesai.\n• Berhasil: ${success}\n• Gagal: ${failed}`);
}
