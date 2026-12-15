import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {randomUUID} from 'node:crypto';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(({command, mode}) => {
  // Local .env may select development for the server. Release bundles must
  // always use React's production renderer and JSX runtime.
  if(command==='build') process.env.NODE_ENV='production';
  const isDevServe = command === 'serve';
  const isDocsBuild = mode === 'single';
  const base = isDocsBuild ? '/Darajati/' : '/';
  const outDir = isDocsBuild ? 'docs' : 'dist';
  const iconVersion = JSON.parse(fs.readFileSync('package.json', 'utf8')).version;
  const buildId=randomUUID();
  return {
    define:{__DARAJATI_BUILD__:JSON.stringify(buildId)},
    base,
    plugins: [
      {name:'app-release-metadata',apply:'build',generateBundle(){this.emitFile({type:'asset',fileName:'app-release.json',source:JSON.stringify({build:buildId,createdAt:new Date().toISOString()})});}},
      react(),
      tailwindcss(),
      VitePWA({
        injectRegister:false,
        registerType: 'autoUpdate',
        strategies:'injectManifest',srcDir:'src',filename:'sw.ts',
        includeManifestIcons: false,
        manifest: {
          id: base,
          name: 'دراجتي — بيع وشراء الدراجات وقطع الغيار في العراق',
          short_name: 'دراجتي',
          description: 'منصة دراجتي لبيع وشراء الدراجات النارية والسكوترات والدراجات الهوائية والكهربائية وقطع الغيار والإكسسوارات في جميع محافظات العراق.',
          theme_color: '#0D2545',
          background_color: '#F4F6F9',
          display: 'standalone',
          dir: 'rtl',
          lang: 'ar',
          start_url: base,
          scope: base,
          prefer_related_applications: false,
          related_applications: [
            {platform:'webapp',url:`${base}manifest.webmanifest`,id:`https://darajati.up.railway.app${base}`},
            {platform:'play',id:'com.darajati.app',url:'https://github.com/alimohzk31-cyber/Darajati/releases/latest'},
          ],
          icons: [
            { src: `pwa-192x192.png?v=${iconVersion}`, sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: `pwa-512x512.png?v=${iconVersion}`, sizes: '512x512', type: 'image/png', purpose: 'any' },
            { src: `pwa-maskable-512x512.png?v=${iconVersion}`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        injectManifest:{globPatterns:['**/*.{js,css,html,ico,png,webp,svg,woff,woff2}'],globIgnores:['marketing/**','**/AdminDashboard*','**/AdminListingEditor*','**/file_*.png','pwa-*.png','apple-touch-icon.png','icon.svg']},
        devOptions:{enabled:false},
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." still resolve in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, outDir);
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            const previewOnlyAssets = new Set(['hero_red_sportbike_1795186795990.jpg', 'hero_urban_commute_1795186796549.jpg', 'reference_hero_bikes.webp', 'sample_honda_red_1795186796623.jpg']);
            const copyDirectory = (source: string, destination: string) => {
              fs.mkdirSync(destination, { recursive: true });
              for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
                const sourcePath = path.join(source, entry.name);
                const destinationPath = path.join(destination, entry.name);
                if (entry.isDirectory()) {
                  copyDirectory(sourcePath, destinationPath);
                } else if (entry.isFile() && !previewOnlyAssets.has(entry.name)) {
                  fs.copyFileSync(sourcePath, destinationPath);
                }
              }
            };
            copyDirectory(srcAssets, distAssets);
            if (isDocsBuild) {
              fs.writeFileSync(path.join(distDir, '.nojekyll'), '');
              fs.copyFileSync(path.join(distDir, 'index.html'), path.join(distDir, '404.html'));
            }
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': import.meta.dirname,
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
    build: {
      target: 'es2022',
      ...(isDocsBuild ? { outDir: 'docs', emptyOutDir: true } : {}),
    },
  };
});
