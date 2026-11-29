// The former SQLite test is preserved in the private pre-migration source backup.
// Forward to the isolated Supabase QA test; never run legacy fixture writes on production.
await import('./test-integrated.mjs');
