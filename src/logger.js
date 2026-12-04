import pino from 'pino';

/**
 * Custom logger untuk Pterodactyl / VPS.
 * Menampilkan timestamp, level berwarna, dan nama sesi secara rapi.
 */
export function createBotLogger(sessionName = 'BOT') {
  const level = process.env.LOG_LEVEL || 'info';

  return pino({
    level,
    base: { session: sessionName },
    transport: {
      target: 'pino-pretty',
      options: {
        colorize: true,
        translateTime: 'SYS:yyyy-mm-dd HH:MM:ss',
        ignore: 'pid,hostname',
        messageFormat: '[{session}] {msg}',
      },
    },
  });
}

/**
 * Logger internal untuk zapo-js agar tidak terlalu berisik di console panel.
 */
export function createProtocolLogger() {
  return pino({
    level: process.env.WA_LOG_LEVEL || 'warn',
    transport: {
      target: 'pino-pretty',
      options: {
        colorize: true,
        translateTime: 'SYS:HH:MM:ss',
        ignore: 'pid,hostname',
      },
    },
  });
}
