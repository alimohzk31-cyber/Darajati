# GitHub Pages

Build with `npm run build:single`, commit the complete `docs/` directory, and select **Deploy from a branch → main → /docs** in GitHub Pages settings.

The standalone Vite build uses `/Darajati/` for scripts, CSS, local images, navigation, sharing links, the manifest and the service worker. It also includes `.nojekyll` and a `404.html` shell for nested URLs. Root deployments and the backend build retain `/`.

GitHub Pages serves static files only. Original listings, categories and slider records, uploads, publishing and editing listings, admin authentication/moderation, reports, analytics and server search require the existing backend and its database. No database or private uploads are included in `docs/`, and no replacement data is generated. Browser favorites/preferences and previously saved public browsing data remain local.

To connect the existing backend later, set the public `VITE_API_BASE_URL` before rebuilding. Allow the Pages origin in backend CORS with the appropriate credential policy. Never put private API keys, `.env`, SQLite files or private uploads into the frontend build.

The previous deployment served the source `index.html` from the repository root and requested `/src/main.tsx` directly. Pages cannot compile TSX. The root-relative paths also escaped the repository prefix. Deploying the compiled `docs/` resolves both issues.
