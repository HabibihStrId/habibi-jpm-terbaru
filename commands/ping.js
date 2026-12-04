import os from 'os';
import { execSync } from 'child_process';

function formatBytes(bytes) {
  const gb = bytes / (1024 ** 3);
  if (gb >= 1) return `${gb.toFixed(2)} GB`;
  const mb = bytes / (1024 ** 2);
  return `${mb.toFixed(2)} MB`;
}

function formatUptime(seconds) {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  return `${d} hari, ${h} jam, ${m} menit, ${s} detik`;
}

function getDiskInfo() {
  try {
    const out = execSync('df -h . | tail -n 1', { encoding: 'utf8' }).trim().split(/\s+/);
    if (out.length >= 5) {
      return `${out[2]} / ${out[1]} (${out[4]})`;
    }
  } catch {
    // Abaikan jika OS tidak mendukung df
  }
  return 'Tidak terdeteksi';
}

export async function handlePing({ reply }) {
  const start = Date.now();
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const usedMem = totalMem - freeMem;
  const disk = getDiskInfo();
  const uptime = formatUptime(process.uptime());
  const latency = Date.now() - start;

  const text = [
    '*STATUS SERVER & BOT*',
    '',
    `• *Respon:* ${latency} ms`,
    `• *OS:* ${os.type()} ${os.release()} (${os.arch()})`,
    `• *RAM:* ${formatBytes(usedMem)} / ${formatBytes(totalMem)}`,
    `• *Disk:* ${disk}`,
    `• *Bot Online:* ${uptime}`,
  ].join('\n');

  await reply(text);
}
