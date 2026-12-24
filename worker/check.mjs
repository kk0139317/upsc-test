import assert from 'node:assert/strict'
import fs from 'node:fs'
import {connect} from './db-local.mjs'
import worker from '../dist/server/index.js'
const db=connect()
let jar=''
async function req(path,method='GET',body,token=jar){
 const r=await worker.fetch(new Request('http://localhost/api/'+path,{method,headers:{cookie:token,'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})}),{DB:db})
 return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]}
}
let m=JSON.parse(fs.readFileSync('question-bank/manifest.json')),ids=new Set(),signatures=new Set(),num=0
for (let f of m){
 let d=JSON.parse(fs.readFileSync('question-bank/'+f.path))
 assert.equal(d.questions.length,100);assert.equal(d.setId,f.setId)
 for(let q of d.questions){
  num++;assert(!ids.has(q.id));ids.add(q.id)
  assert(q.question.en.trim()&&q.question.hi.trim());assert(q.explanation.en.trim()&&q.explanation.hi.trim())
  assert.equal(q.options.length,4);assert.equal(new Set(q.options.map(t=>t.en)).size,4);assert(q.options.every(t=>t.en&&t.hi))
  assert(q.answer>=0&&q.answer<4&&Number.isInteger(q.answer))
  const sig=q.question.en+'|'+q.options.map(o=>o.en).sort().join('|')
  assert(!signatures.has(sig),'duplicate '+q.id);signatures.add(sig)
 }
}
assert.equal(m.length,20);assert.equal(num,2000)
const bundledCount=fs.readdirSync('question-bank',{recursive:true}).filter(file=>file.endsWith('.json')&&!file.endsWith('manifest.json')).length
assert.equal((await req('catalog')).status,401)
assert.equal((await req('login','POST',{username:'kundan',password:'wrong'})).status,401)
// Tests use password from the local test environment rather than persisting it in code.
const K=process.env.KUNDAN_PASS,A=process.env.ANANYA_PASS
if (!K||!A)throw Error('Provide test passwords as environment variables')
let k=await req('login','POST',{username:'kundan',password:K});assert.equal(k.status,200);jar=k.cookie
let c=(await req('catalog')).data;assert.equal(c.sets.length,bundledCount+1);assert.equal(c.baseline.length,1)
assert.equal(c.sets.find(set=>set.setId==='polity-01').chapter,'Merged')
assert.equal(c.sets.find(set=>set.setId==='polity-u01-s01').chapter,'Unit 01 — Basic Concepts')
let start=(await req('start','POST',{setId:'polity-01'})).data
assert(!('answer' in start.set.questions[0]));assert(!('explanation' in start.set.questions[0]))
let oldOrder=start.attempt.payload.order
let d=JSON.parse(fs.readFileSync('question-bank/polity/set-01.json'))
let p=start.attempt.payload
p.answers=d.questions.map((q,i)=>i<70?q.answer:i<95?(q.answer+1)%4:null);p.flags[99]=true;p.position=99;p.elapsed=70
let save=await req('attempt/'+start.attempt.id,'PUT',p);assert.equal(save.status,200)
let resume=await req('start','POST',{setId:'polity-01'});assert.equal(resume.data.attempt.id,start.attempt.id);assert.equal(resume.data.attempt.payload.position,99)
let an=await req('login','POST',{username:'ananya',password:A},'')
assert.equal(an.status,200)
let ac=await req('catalog','GET',undefined,an.cookie);assert.equal(ac.data.sets.length,bundledCount);assert.equal(ac.data.progress.length,0);assert.equal(ac.data.baseline.length,0)
assert.equal((await req('attempt/'+start.attempt.id,'GET',undefined,an.cookie)).status,404)
assert.equal((await req('import','POST',d,an.cookie)).status,403)
assert.equal((await req('download/polity-01.json','GET',undefined,an.cookie)).status,403)
let sub=await req('attempt/'+start.attempt.id,'PUT',{...p,submit:true});assert.equal(sub.status,200);assert.equal(sub.data.attempt.result.correct,70);assert.equal(sub.data.attempt.result.wrong,25);assert.equal(sub.data.attempt.result.skipped,5);assert.equal(sub.data.attempt.result.marks,123.325);assert('answer' in sub.data.set.questions[0])
assert.equal((await req('attempt/'+start.attempt.id,'PUT',p)).status,409)
let ret=(await req('start','POST',{setId:'polity-01'})).data;assert(ret.attempt.payload.order.every((a,i)=>a.every((v,j)=>v!==oldOrder[i][j])));assert(ret.attempt.payload.answers.every(v=>v===null))
let score=await req('catalog');assert.equal(score.data.progress.length,2);assert.equal(score.data.progress[0].result.marks,123.325)
let ex={...d,setId:'history-01',subjectId:'history',subject:'History',subjectHi:'इतिहास'}
let imp=await req('import','POST',ex);assert.equal(imp.status,201);assert.equal((await req('import','POST',ex)).status,409)
assert.equal(imp.data.set.chapter,'Merged')
const categorized={...ex,setId:'history-02',chapter:' Ancient History '}
assert.equal((await req('import','POST',categorized)).data.set.chapter,'Ancient History')
const imported=(await req('catalog','GET',undefined,an.cookie)).data.sets
assert.equal(imported.find(set=>set.setId==='history-01').chapter,'Merged')
assert.equal(imported.find(set=>set.setId==='history-02').chapter,'Ancient History')
const legacy={...ex,setId:'history-legacy'}
await db.prepare('INSERT INTO extra_sets(set_id,payload,created_at) VALUES(?,?,?)').bind(legacy.setId,JSON.stringify(legacy),Date.now()).run()
assert.equal((await req('catalog')).data.sets.find(set=>set.setId===legacy.setId).chapter,'Merged')
assert.equal((await req('import','POST',{...ex,setId:'history-03',chapter:{name:'Invalid'}})).status,400)
let bad={...ex,setId:'history-02',questions:[]};assert.equal((await req('import','POST',bad)).status,400)
assert.equal((await req('logout','POST',{})).status,200);assert.equal((await req('catalog')).status,401)
db.close()
console.log('2000 unique question signatures, 20 valid sets, account isolation, authentication, drafts, scoring, immutable submission, shuffle, import and logout passed')
