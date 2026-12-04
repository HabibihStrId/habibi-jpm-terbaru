export async function getJoinedGroups(client) {
  if (typeof client.group?.queryAllGroups === 'function') {
    return await client.group.queryAllGroups();
  }
  return [];
}

export async function handleListGc({ client, reply, isOwner }) {
  if (!isOwner) return reply('Perintah ini khusus Owner/Dev.');

  const groups = await getJoinedGroups(client);
  if (!groups.length) {
    return reply('Bot belum bergabung ke grup mana pun.');
  }

  const lines = groups.map((g, i) => {
    const jid = g.jid || g.id || '-';
    const name = g.subject || 'Tanpa Nama';
    return `${i + 1}. *${name}*\n   ID: \`${jid}\``;
  });

  await reply(`*DAFTAR GRUP (${groups.length})*\n\n${lines.join('\n')}`);
}
