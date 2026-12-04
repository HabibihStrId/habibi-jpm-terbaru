export async function handleSwgc({ client, args, reply, isOwner, chatId, sender }) {
  if (!isOwner) return reply('Perintah ini khusus Owner/Dev.');

  const raw = args.join(' ').trim();
  let targetGc = chatId;
  let text = raw;

  if (raw.includes('|')) {
    const [gcPart, ...msgParts] = raw.split('|');
    targetGc = gcPart.trim();
    text = msgParts.join('|').trim();
  }

  if (!targetGc?.endsWith('@g.us') || !text) {
    return reply('Format salah. Contoh:\n• Di dalam grup: `.swgc Halo semua`\n• Dari private chat: `.swgc 120363xxx@g.us|Halo semua`');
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
    await client.message.send(targetGc, payload);
    await reply(`SWGC berhasil dikirim ke \`${targetGc}\`.`);
  } catch (err) {
    await reply(`Gagal mengirim SWGC: ${err?.message || err}`);
  }
}
