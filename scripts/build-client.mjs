import './sync-release.mjs';
// A developer's local NODE_ENV must never ship React's development renderer.
process.env.NODE_ENV='production';
const {build}=await import('vite');
await build({mode:process.argv.includes('--single')?'single':'production'});
