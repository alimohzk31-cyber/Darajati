import 'dotenv/config';
import pg from 'pg';
import fs from 'node:fs';
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required. SQLite is migration-only.');
// Preserve integer API values, including ids and millisecond session timestamps.
pg.types.setTypeParser(20, value => { const n=Number(value); if(!Number.isSafeInteger(n)) throw new Error('Unsafe database integer'); return n; });
pg.types.setTypeParser(1082, value => value);
const schema=process.env.DATABASE_SCHEMA||'public';
if(!/^[a-z][a-z0-9_]*$/.test(schema))throw new Error('Invalid database schema');
if(schema!=='public'&&process.env.NODE_ENV!=='test')throw new Error('Non-public schemas are test-only');
export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, min:1, max: 5, keepAlive:true,keepAliveInitialDelayMillis:10000,options:`-c search_path=${schema}`,
  ssl: process.env.PGSSL === 'disable' && process.env.NODE_ENV === 'test' ? false : { rejectUnauthorized: true, ca: fs.readFileSync(process.env.SUPABASE_CA_PATH || 'supabase-root.crt','utf8') },
  connectionTimeoutMillis: 15000, idleTimeoutMillis: 30000, statement_timeout: 15000, query_timeout: 20000,
  // Supabase's pooler can ignore startup timeout parameters. Await SQL setup
  // before lending a connection; failed initialization destroys it in pg-pool.
  onConnect: async client => {
   const setup:pg.QueryConfig & {query_timeout:number}={text:"SET statement_timeout='15s'; SET lock_timeout='10s'; SET idle_in_transaction_session_timeout='30s'",query_timeout:5000};
   await client.query(setup);
  } });
pool.on('error', () => console.error('Database idle connection lost; the pool will reconnect on the next request.'));

// Keeps the existing parameterized repository queries while adapting the small
// SQLite SQL dialect surface. No client-supplied SQL is accepted by this layer.
export function postgresSql(source: string): string {
 let sql=source.trim().replace(/;$/, '');
 const ignore=/^INSERT OR IGNORE\b/i.test(sql);
 sql=sql.replace(/^INSERT OR IGNORE\b/i,'INSERT');
 if(/^INSERT OR REPLACE INTO media_assets/i.test(sql)) sql=sql.replace(/^INSERT OR REPLACE/i,'INSERT')+' ON CONFLICT(filename) DO UPDATE SET upload_token_hash=excluded.upload_token_hash,listing_id=excluded.listing_id';
 sql=sql.replace(/datetime\('now'\)/gi,"to_char(CURRENT_TIMESTAMP AT TIME ZONE 'UTC','YYYY-MM-DD HH24:MI:SS')")
  .replace(/date\('now',\s*\?\)/gi,'(CURRENT_DATE + ?::interval)')
  .replace(/date\('now'\)/gi,'CURRENT_DATE')
  .replace(/\bLIKE\b/gi,'ILIKE');
 let i=0; let quoted=false; let out='';
 for(let p=0;p<sql.length;p++){const ch=sql[p];if(ch==="'"){if(quoted && sql[p+1]==="'"){out+="''";p++;continue;}quoted=!quoted;}out+=ch==='?'&&!quoted?`$${++i}`:ch;}
 if(ignore) out+=' ON CONFLICT DO NOTHING';
 return out;
}
function repository(executor: Pick<pg.Pool, 'query'>) { return {
 prepare(source: string) {
  const sql=postgresSql(source);
  return {
   async all(...values: any[]): Promise<any[]> { return (await executor.query(sql,values)).rows; },
   async get(...values: any[]): Promise<any> { return (await executor.query(sql,values)).rows[0]; },
   async run(...values: any[]): Promise<{changes:number;lastInsertRowid:number|null}> {
    const table=/^INSERT INTO\s+(\w+)/i.exec(sql)?.[1];
    const hasId=table && ['categories','listings','search_synonyms','sliders','reports','admin_users','admin_audit_logs','site_visits','admin_notifications'].includes(table);
    const result=await executor.query(sql+(hasId?' RETURNING id':''),values);
    return {changes:result.rowCount||0,lastInsertRowid:result.rows[0]?.id??null};
   },
  };
 },
}; }
export const db = {
 ...repository(pool),
 async transaction<T>(work: (tx: ReturnType<typeof repository>) => Promise<T>): Promise<T> {
  const client=await pool.connect();
  let discard: Error | undefined;
  try {await client.query('BEGIN');const result=await work(repository(client));await client.query('COMMIT');return result;}
  catch(error){
   // A client-side read deadline does not cancel an in-flight server query.
   // Destroy that connection instead of queuing rollback behind the stuck query.
   if(error instanceof Error && error.message==='Query read timeout') discard=error;
   else try {const rollback:pg.QueryConfig & {query_timeout:number}={text:'ROLLBACK',query_timeout:5000};await client.query(rollback);}
   catch(rollbackError){discard=rollbackError instanceof Error?rollbackError:new Error('Rollback failed');}
   throw error;
  }
  finally{client.release(discard);}
 },
 async close(){await pool.end();},
};
