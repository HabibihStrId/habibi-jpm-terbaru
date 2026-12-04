import { setting } from '../setting.js';

export async function handleSwch({ client, args, reply, isOwner, sender }) {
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

  const authorJid = sender.includes('@') ? sender : `${sender}@s.whatsapp.net`;
  const payload = {
    groupStatusMessageV2: {
      message: {
        extendedTextMessage: {
          text,
          contextInfo: {
            isGroupStatus: true,
            statusAttributions: [{ type: 6, groupStatus: { authorJid } }],
          },
        },
      },
    },
  };

  try {
    if (typeof client.relayMessage === 'function') {
      await client.relayMessage(targetCh, payload, {});
    } else if (typeof client.sendMessage === 'function') {
      await client.sendMessage(targetCh, payload);
    } else {
      return reply('Metode pengiriman status saluran tidak tersedia di client.');
    }
    await reply(`Status Saluran berhasil dikirim ke \`${targetCh}\`.`);
  } catch (err) {
    await reply(`Gagal mengirim Status Saluran: ${err?.message || err}`);
  }
}
