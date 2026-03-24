import { createLogger, format, transports } from 'winston';
import { config } from './env';
import fs from 'fs';
fs.mkdirSync('./logs', { recursive: true });
export const logger = createLogger({
  level: config.LOG_LEVEL,
  format: format.combine(
    format.timestamp({ format: 'HH:mm:ss' }),
    format.printf(({ timestamp, level, message }) => `[${timestamp}] ${level.toUpperCase()} ${message}`)
  ),
  transports: [
    new transports.Console(),
    new transports.File({ filename: './logs/nexus.log', maxsize: 5_000_000, maxFiles: 3 }),
  ],
});
