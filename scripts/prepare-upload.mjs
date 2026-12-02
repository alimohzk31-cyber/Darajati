import fs from 'node:fs';
import path from 'node:path';
const target = path.resolve('release', `github-upload-${Date.now()}`);
const included = ['src', 'shared', 'server', 'scripts', 'public', 'supabase', 'package.json', 'package-lock.json', 'index.html', 'tsconfig.json', 'vite.config.ts', 'metadata.json', '.gitignore', '.dockerignore', '.env.example', 'Dockerfile', 'render.yaml', 'supabase-root.crt', 'capacitor.config.ts', 'README.md', 'RENDER_FREE.md', 'IMPLEMENTATION_REPORT.md', 'PRODUCTION_CHECKS.md'];
function copy(source, destination) {
  if (fs.statSync(source).isDirectory()) {
    fs.mkdirSync(destination, { recursive: true });
    for (const name of fs.readdirSync(source)) {
      if(['.temp','.branches'].includes(name)||(name.startsWith('.env')&&name!=='.env.example'))continue;
      copy(path.join(source, name), path.join(destination, name));
    }
  } else fs.copyFileSync(source, destination, fs.constants.COPYFILE_EXCL);
}
fs.mkdirSync(target, { recursive: true });
for (const source of [...included, 'server.ts']) copy(source, path.join(target, source));
fs.writeFileSync(path.join(target, 'UPLOAD_FILES.txt'), [...included, 'server.ts', 'UPLOAD_FILES.txt'].join('\n') + '\n');
console.log(`Upload only the CONTENTS of: ${target}`);
console.log('Runtime database, uploads, secrets, backups, old Pages builds and node_modules are excluded.');
