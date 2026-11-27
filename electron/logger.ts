import fs from 'node:fs';
import path from 'node:path';

export class Logger {
  private readonly filePath: string;

  constructor(directory: string) {
    fs.mkdirSync(directory, { recursive: true });
    this.filePath = path.join(directory, 'main.log');
  }

  info(message: string): void {
    this.write('INFO', message);
  }

  error(message: string, error?: unknown): void {
    const detail = error instanceof Error ? `\n${error.stack ?? error.message}` : error ? `\n${String(error)}` : '';
    this.write('ERROR', `${message}${detail}`);
  }

  private write(level: 'INFO' | 'ERROR', message: string): void {
    const line = `[${new Date().toISOString()}] [${level}] ${message}\n`;
    try {
      fs.appendFileSync(this.filePath, line, 'utf8');
    } catch {
      // Logging must never crash the application.
    }
    if (level === 'ERROR') console.error(message);
    else console.log(message);
  }
}
