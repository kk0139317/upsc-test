import {DatabaseSync} from 'node:sqlite'
import fs from 'node:fs'
export function connect(filename=':memory:'){
 const s=new DatabaseSync(filename)
 s.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;')
 for (const f of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort()){
  s.exec('CREATE TABLE IF NOT EXISTS local_migrations (name TEXT PRIMARY KEY)')
  if(!s.prepare('SELECT name FROM local_migrations WHERE name=?').get(f)){
   s.exec('BEGIN')
   try{s.exec(fs.readFileSync('drizzle/'+f,'utf8'));s.prepare('INSERT INTO local_migrations(name) VALUES(?)').run(f);s.exec('COMMIT')}catch(e){s.exec('ROLLBACK');throw e}
  }
 }
 function stmt(q,params=[]){return {bind:(...p)=>stmt(q,p),first:async()=>s.prepare(q).get(...params)||null,all:async()=>({results:s.prepare(q).all(...params)}),run:async()=>({meta:{changes:s.prepare(q).run(...params).changes}})}}
 return {prepare:stmt,close:()=>s.close()}
}
