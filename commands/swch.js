import { setting } from '../setting.js';

export async function handleSwch({ client, args, reply, isOwner }) {
  if (!isOwner) return reply('Perintah ini khusus Owner/Dev.');

  const raw = args.join(' ').trim();
  let targetCh = setting.channelId;
  let text = raw;

  if (raw.includes('|')) {
    const [chPart, ...msgParts] = raw.split('|');
    targetCh = chPart.trim();
    text = msgParts.join('|').trim();
  }

  if (!targetCh?.endsWith('@newsletter') || targetCh.includes('xxxxxx') || !text) {
    return reply('Isi `channelId` di `setting.js` terlebih dahulu (pastikan nomor bot adalah pemilik/admin di saluran tersebut).\n\nContoh pakai:\n• `.swch Halo pengikut saluran!`');
  }

  try {
    await client.newsletter.send(targetCh, { type: 'text', text });
    await reply(`Pesan Saluran berhasil dikirim ke \`${targetCh}\`.`);
  } catch (err) {
    await reply(`Gagal mengirim ke Saluran: ${err?.message || err}`);
  }
}
