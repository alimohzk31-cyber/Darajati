import 'dotenv/config';
process.env.NODE_ENV='test';
process.env.DATABASE_SCHEMA='darajati_qa_20261129';
process.env.SUPABASE_MEDIA_BUCKET='darajati-qa-media';
process.env.PORT='3002';
process.env.APP_URL='http://localhost:3002';
process.argv.push('--production');
await import('../build/server.mjs');
