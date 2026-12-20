import {createClient} from '@libsql/client';
import fs from 'node:fs';
const db=createClient({url:process.env.TURSO_DATABASE_URL,authToken:process.env.TURSO_AUTH_TOKEN});
const sql=fs.readFileSync('drizzle/0000_study.sql','utf8').replaceAll('CREATE TABLE ','CREATE TABLE IF NOT EXISTS ').replaceAll('CREATE INDEX ','CREATE INDEX IF NOT EXISTS ');
await db.batch(sql.split('--> statement-breakpoint').map(s=>s.trim()).filter(Boolean),'write');db.close();console.log('Database ready');
