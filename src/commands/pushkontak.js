import { setting } from '../setting.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function handlePushkontak({ client, args, reply, sendText, isOwner, chatId }) {
  if (!isOwner) return reply('Perintah ini khusus Owner/Dev.');

  const raw = args.join(' ').trim();
  let targetGc = chatId;
  let message = raw;

  if (raw.includes('|')) {
    const [gcPart, ...msgParts] = raw.split('|');
    targetGc = gcPart.trim();
    message = msgParts.join('|').trim();
  }

  if (!targetGc?.endsWith('@g.us') || !message) {
    return reply('Format salah. Contoh:\n• Di dalam grup: `.pushkontak Halo kak`\n• Dari private chat: `.pushkontak 120363xxx@g.us|Halo kak`');
  }

  let participants = [];
  if (typeof client.group?.metadata === 'function') {
    const meta = await client.group.metadata(targetGc);
    participants = meta?.participants || [];
  } else if (typeof client.groupMetadata === 'function') {
    const meta = await client.groupMetadata(targetGc);
    participants = meta?.participants || [];
  }

  if (!participants.length) {
    return reply('Gagal mengambil daftar anggota grup.');
  }

  await reply(`Memulai Pushkontak ke *${participants.length}* anggota...`);

  let success = 0;
  let failed = 0;
  for (const p of participants) {
    const jid = p.id || p.jid;
    if (!jid || jid.includes(setting.botNumber)) continue;
    try {
      await sendText(jid, message);
      success += 1;
    } catch {
      failed += 1;
    }
    await sleep(setting.pushkontakDelayMs);
  }

  await reply(`Pushkontak selesai.\n• Berhasil: ${success}\n• Gagal: ${failed}`);
}
