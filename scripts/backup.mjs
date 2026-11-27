import 'dotenv/config';
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
const root = process.env.RAILWAY_VOLUME_MOUNT_PATH;
const source = path.resolve(process.env.DATABASE_PATH || (root ? `${root}/darajati.db` : 'data/darajati.db'));
const uploads = path.resolve(process.env.UPLOADS_DIR || (root ? `${root}/uploads` : 'uploads'));
const target = path.resolve(process.argv[2] || `private-backups/${new Date().toISOString().replace(/[:.]/g, '-')}`);
if (fs.existsSync(target)) throw new Error('Backup destination already exists; refusing to overwrite.');
fs.mkdirSync(target, { recursive: true });
const db = new Database(source, { readonly: true, fileMustExist: true });
try {
  await db.backup(path.join(target, 'darajati.db'));
  function copyDirectory(source, destination) {
    fs.mkdirSync(destination, { recursive: true });
    for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
      const from = path.join(source, entry.name), to = path.join(destination, entry.name);
      if (entry.isDirectory()) copyDirectory(from, to);
      else if (entry.isFile()) fs.copyFileSync(from, to, fs.constants.COPYFILE_EXCL);
    }
  }
  if (fs.existsSync(uploads)) copyDirectory(uploads, path.join(target, 'uploads'));
  const check = new Database(path.join(target, 'darajati.db'), { readonly: true });
  if (check.pragma('integrity_check', { simple: true }) !== 'ok') throw new Error('Backup integrity check failed');
  check.close();
  console.log(`Private backup saved: ${target}`);
  console.log('Pause writes during backup for a consistent database + media snapshot. Never upload this directory to GitHub.');
} finally { db.close(); }
