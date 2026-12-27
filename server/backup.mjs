import fs from 'node:fs';
import path from 'node:path';

const dbFile = process.env.MOBEEN_DB_PATH || path.join(process.cwd(), 'server', 'data', 'mobeen_drive.sqlite');
const backupDir = path.join(process.cwd(), 'server', 'backups');
fs.mkdirSync(backupDir, { recursive: true });

if (!fs.existsSync(dbFile)) {
  console.error(`Database file not found at ${dbFile}`);
  process.exit(1);
}

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const dest = path.join(backupDir, `mobeen_drive-${stamp}.sqlite`);
fs.copyFileSync(dbFile, dest);
console.log(`Database backup created: ${dest}`);
