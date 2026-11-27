import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';

const volume = process.env.RAILWAY_VOLUME_MOUNT_PATH;
const adminPin = String(process.env.ADMIN_PIN || '').trim();
if (adminPin && (adminPin.length < 6 || adminPin.length > 128)) {
  throw new Error('ADMIN_PIN must contain 6 to 128 characters.');
}
if (process.env.RAILWAY_ENVIRONMENT_ID && !volume) {
  throw new Error('Attach a Railway Volume at /data before starting. Persistent storage is required.');
}
const root = path.resolve(volume || '.');
export const storage = {
  databasePath: path.resolve(process.env.DATABASE_PATH || (volume ? path.join(root, 'darajati.db') : './data/darajati.db')),
  uploadsDir: path.resolve(process.env.UPLOADS_DIR || (volume ? path.join(root, 'uploads') : './uploads')),
};
if (volume) {
  for (const location of Object.values(storage)) {
    const relative = path.relative(root, location);
    if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
      throw new Error('DATABASE_PATH and UPLOADS_DIR must be inside the Railway Volume.');
    }
  }
  fs.accessSync(root, fs.constants.W_OK);
}
