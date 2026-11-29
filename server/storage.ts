import 'dotenv/config';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
// Scratch space only. Durable media lives exclusively in Supabase Storage.
export const storage={uploadsDir:fs.mkdtempSync(path.join(os.tmpdir(),'darajati-uploads-'))};
