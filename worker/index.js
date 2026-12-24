const enc=new TextEncoder()
const now=()=>Date.now()
const json=(v,status=200,headers={})=>new Response(JSON.stringify(v),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff',...headers}})
const fail=(message,status=400)=>json({error:message},status)
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('')
async function digest(v){return hex(await crypto.subtle.digest('SHA-256',enc.encode(v)))}
async function hashPassword(value,salt){
 let key=await crypto.subtle.importKey('raw',enc.encode(value),'PBKDF2',false,['deriveBits'])
 return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:enc.encode(salt),iterations:100000},key,256))
}
const accounts={
 kundan:{
  name:'Kundan',
  salt:'899eafe626526d16266478742c238aa8',
  hash:'e5b48cdf67b85979a266dcaa7012ba35b1766687751edb44bb448407582107bf',
 },
 ananya:{
  name:'Ananya',
  salt:'d76f13fd271fe7db7e54685d7ecee488',
  hash:'99af199d0a3c0cdfcc14443ececedeccd37ce3ea62a3b9c38f26fe45d15df34b',
 },
}
function same(a,b){if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0}
const id=()=>crypto.randomUUID()
async function auth(token,db){
 if(!token)return null
 const row=await db.prepare('SELECT username FROM profile_sessions WHERE token_hash=? AND expires_at>?').bind(await digest(token),now()).first()
 return row&&Object.hasOwn(accounts,row.username)?row.username:null
}
function profile(username){return {username,name:accounts[username].name,admin:username==='kundan'}}
function accessible(setId,user){return setId!=='legacy-c'||user==='kundan'}
async function getSet(db,setId,user){if(!accessible(setId,user))return null; if(Object.hasOwn(BANK,setId))return BANK[setId];let row=await db.prepare('SELECT payload FROM extra_sets WHERE set_id=?').bind(setId).first();return row?JSON.parse(row.payload):null}
function chapterName(d){
 const chapter=typeof d.chapter==='string'?d.chapter.trim():''
 return !chapter||chapter.toLowerCase()==='merged'?'Merged':chapter
}
function meta(d){return {setId:d.setId,subjectId:d.subjectId,subject:d.subject,subjectHi:d.subjectHi,chapter:chapterName(d),title:d.title,count:d.questions.length,durationMinutes:d.durationMinutes,pyq:d.questions.filter(x=>x.sourceType==='pyq').length}}
function permutation(old){
 let a=[0,1,2,3]
 do{for(let j=3;j>0;j--){let b=crypto.getRandomValues(new Uint32Array(1))[0]%(j+1);[a[j],a[b]]=[a[b],a[j]]}}while(old&&a.some((v,i)=>old[i]===v))
 return a
}
function validAnswers(a,n){return Array.isArray(a)&&a.length===n&&a.every(x=>x===null||Number.isInteger(x)&&x>=0&&x<4)}
function payloadOf(d,prior=null){return {answers:Array(d.questions.length).fill(null),flags:Array(d.questions.length).fill(false),position:0,order:d.questions.map((_,i)=>permutation(prior?.order?.[i])),elapsed:0}}
function summaries(result,questions){
 let out=Object.create(null)
 for(let i=0;i<questions.length;i++){
  let t=questions[i].topic,r=result.status[i],x=out[t]||={total:0,correct:0,wrong:0,skipped:0}
  x.total++;x[r==='correct'?'correct':r==='wrong'?'wrong':'skipped']++
 }
 return out
}
function score(d,a){
 let correct=0,wrong=0,skipped=0,status=[]
 for(let i=0;i<d.questions.length;i++){if(a[i]==null){skipped++;status.push('skipped')}else if(a[i]===d.questions[i].answer){correct++;status.push('correct')}else{wrong++;status.push('wrong')}}
 const marks=Math.round((2*correct-.667*wrong)*1000)/1000
 let r={correct,wrong,skipped,marks,total:d.questions.length*2,accuracy:correct+wrong?100*correct/(correct+wrong):null,status}
 r.topics=summaries(r,d.questions);r.pyq={correct:0,wrong:0,skipped:0};for(let i=0;i<d.questions.length;i++)if(d.questions[i].sourceType==='pyq')r.pyq[status[i]]++
 return r
}
function sanitizePayload(d,p,old){
 const n=d.questions.length
 if(!validAnswers(p.answers,n)||!Array.isArray(p.flags)||p.flags.length!==n||p.flags.some(x=>typeof x!=='boolean'))return null
 return {...old,answers:p.answers,flags:p.flags,position:Math.min(n-1,Math.max(0,Number.isInteger(p.position)?p.position:0)),elapsed:Math.min(2e6,Math.max(Number(old.elapsed||0),Math.floor(Number(p.elapsed)||0)))}
}
const rowView=row=>({id:row.id,setId:row.set_id,createdAt:row.created_at,updatedAt:row.updated_at,submittedAt:row.submitted_at,payload:JSON.parse(row.payload),result:row.result?JSON.parse(row.result):null})
function questionView(d,review){return {...meta(d),questions:d.questions.map(q=>review?q:(({answer,explanation,reference,concepts,topic,chapter,...safe})=>safe)(q))}}
async function getAttempt(db,user,attemptId){return db.prepare('SELECT * FROM test_attempts WHERE id=? AND username=?').bind(attemptId,user).first()}
async function storeAttempt(db,user,d,p,completed=false,fixedId=null,created=now()){
 let r=completed?score(d,p.answers):null,attemptId=fixedId||id()
 await db.prepare('INSERT OR IGNORE INTO test_attempts (id,username,set_id,created_at,updated_at,submitted_at,payload,result) VALUES (?,?,?,?,?,?,?,?)').bind(attemptId,user,d.setId,created,now(),completed?created:null,JSON.stringify(p),r?JSON.stringify(r):null).run()
 return getAttempt(db,user,attemptId)
}
function validate(d){
 if(!d||d.schemaVersion!==1||!['subjectId','setId'].every(k=>typeof d[k]==='string'&&/^[a-z0-9][a-z0-9-]{1,59}$/.test(d[k]))||!['subject','subjectHi','title'].every(k=>typeof d[k]==='string'&&d[k].trim()&&d[k].length<=120)||!Number.isInteger(d.durationMinutes)||d.durationMinutes<1||d.durationMinutes>300||!Array.isArray(d.questions)||d.questions.length!==100)return 'Use schemaVersion 1 and exactly 100 questions, with valid subject/set IDs and duration.'
 if(d.chapter!=null&&(typeof d.chapter!=='string'||d.chapter.trim().length>120))return 'Chapter must be a name of up to 120 characters.'
 const validBi=x=>x&&['en','hi'].every(k=>typeof x[k]==='string'&&x[k].trim()&&x[k].length<=15000)
 const ids=new Set()
 for(const q of d.questions){
  if(!q||typeof q.id!=='string'||!q.id.trim()||ids.has(q.id)||typeof q.topic!=='string'||!q.topic.trim()||q.topic.length>160||!validBi(q.question)||!validBi(q.explanation)||!Array.isArray(q.options)||q.options.length!==4||!q.options.every(validBi)||new Set(q.options.map(x=>x.en.trim())).size!==4||!Number.isInteger(q.answer)||q.answer<0||q.answer>3)return 'Every question needs a unique ID, topic, bilingual question/options/explanation and one zero-based answer index.'
  ids.add(q.id)
 }
 return null
}
async function route(req,env){
 const url=new URL(req.url),path=url.pathname,method=req.method,db=env.DB
 if(path==='/index.html'||path==='/block-c.html')return Response.redirect(new URL('/',url),302)
 if(ASSETS[path]){const a=ASSETS[path];return new Response(a.body,{headers:{'content-type':a.type,'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'same-origin'}})}
 if(!path.startsWith('/api/'))return fail('Page not found',404)
 if(!db)return fail('Study storage is unavailable',503)
 if(!['GET','HEAD'].includes(method)){let origin=req.headers.get('origin');if(origin&&origin!==url.origin)return fail('Invalid request origin',403)}
 const session=env.session
 const sessionToken=session?session.token:req.headers.get('cookie')?.match(/(?:^|;\s*)study_session=([a-f0-9]{64})/)?.[1]
 const secure=url.protocol==='https:'?'; Secure':''
 const cookie=(token,age)=>'study_session='+token+'; HttpOnly; SameSite=Strict; Path=/; Max-Age='+age+secure
 if(path==='/api/login'&&method==='POST'){
  const b=await req.json().catch(()=>null)
  if(typeof b?.username!=='string'||typeof b.password!=='string')return fail('Enter a username and password.',400)
  const username=b.username.toLowerCase().trim(),pw=b.password
  if(pw.length>256||username.length>64)return fail('Invalid username or password',401)
  const scope=await digest((req.headers.get('oai-authenticated-user-id')||req.headers.get('cf-connecting-ip')||'local')+'|'+username)
  let limit=await db.prepare('SELECT tries,until_at FROM login_limits WHERE scope=?').bind(scope).first(),t=now()
  if(limit&&limit.until_at>t&&limit.tries>=8)return fail('Too many login attempts. Try again in 10 minutes.',429)
  const a=Object.hasOwn(accounts,username)?accounts[username]:null
  const expected=await hashPassword(pw,a?.salt||'00000000000000000000000000000000')
  if(!a||!same(expected,a.hash)){
   await db.prepare('INSERT INTO login_limits(scope,tries,until_at) VALUES(?,?,?) ON CONFLICT(scope) DO UPDATE SET tries=excluded.tries,until_at=excluded.until_at').bind(scope,limit?.until_at>t?limit.tries+1:1,limit?.until_at>t?limit.until_at:t+600000).run()
   return fail('Invalid username or password',401)
  }
  await db.prepare('DELETE FROM login_limits WHERE scope=?').bind(scope).run()
  const token=hex(crypto.getRandomValues(new Uint8Array(32)))
  await db.prepare('INSERT INTO profile_sessions(token_hash,username,expires_at) VALUES(?,?,?)').bind(await digest(token),username,t+7*86400000).run()
  if(session){session.token=token;return json({profile:profile(username)})}
  return json({profile:profile(username)},200,{'set-cookie':cookie(token,604800)})
 }
 const user=await auth(sessionToken,db)
 if(!user)return fail('Sign in to your study account',401)
 if(path==='/api/logout'&&method==='POST'){
  await db.prepare('DELETE FROM profile_sessions WHERE token_hash=?').bind(await digest(sessionToken)).run()
  if(session){session.token=null;return json({ok:true})}
  return json({ok:true},200,{'set-cookie':cookie('',0)})
 }
 if(path==='/api/me')return json({profile:profile(user)})
 if(path==='/api/catalog'&&method==='GET'){
  const extra=await db.prepare('SELECT payload FROM extra_sets ORDER BY set_id').all()
  const sets=[...Object.values(BANK).filter(d=>accessible(d.setId,user)),...extra.results.map(r=>JSON.parse(r.payload))].map(meta)
  const rows=await db.prepare('SELECT id,set_id,created_at,updated_at,submitted_at,result,payload FROM test_attempts WHERE username=? ORDER BY created_at ASC').bind(user).all()
  const progress=rows.results.map(r=>({id:r.id,setId:r.set_id,createdAt:r.created_at,updatedAt:r.updated_at,submittedAt:r.submitted_at,result:r.result?JSON.parse(r.result):null,answered:JSON.parse(r.payload).answers.filter(x=>x!=null).length,elapsed:JSON.parse(r.payload).elapsed||0}))
  return json({sets,progress,baseline:user==='kundan'?[{title:'GT-01-A',correct:9,wrong:11,skipped:0,marks:10.663,total:40}]:[]})
 }
 if(path==='/api/start'&&method==='POST'){
  const b=await req.json(),d=await getSet(db,b.setId,user);if(!d)return fail('Set not found',404)
  const row=await db.prepare('SELECT * FROM test_attempts WHERE username=? AND set_id=? ORDER BY created_at DESC LIMIT 1').bind(user,d.setId).first()
  if(row&&!row.submitted_at)return json({attempt:rowView(row),set:questionView(d,false)})
  const prior=row?JSON.parse(row.payload):null
  const created=await storeAttempt(db,user,d,payloadOf(d,prior))
  return json({attempt:rowView(created),set:questionView(d,false)})
 }
 if(path==='/api/import-legacy'&&method==='POST'){
  if(user!=='kundan')return fail('Legacy data is assigned to Kundan',403)
  const b=await req.json(),jobs=[['legacy-c',b.c],['polity-01',b.full]]
  let imported=0
  for(const [sid,old] of jobs){if(!old)continue;const d=BANK[sid],n=d.questions.length
   const existing=await db.prepare('SELECT id FROM test_attempts WHERE username=? AND set_id=? LIMIT 1').bind(user,sid).first()
   if(existing)continue
   const history=Array.isArray(old.h)?old.h.slice(0,50):[]
   const attempts=history.map(p=>[p,true])
   if(!old.done)attempts.push([old,false])
   for(let j=0;j<attempts.length;j++){const [p,done]=attempts[j]
    const a=Array.from({length:n},(_,i)=>Number.isInteger(p.a?.[i])&&p.a[i]>=0&&p.a[i]<4?p.a[i]:null)
    const order=Array.from({length:n},(_,i)=>Array.isArray(p.o?.[i])&&p.o[i].length===4&&new Set(p.o[i]).size===4&&p.o[i].every(v=>Number.isInteger(v)&&v>=0&&v<4)?p.o[i]:[0,1,2,3])
    const payload={answers:a,flags:Array.from({length:n},(_,i)=>!!p.f?.[i]),position:Math.min(n-1,Math.max(0,Number(p.p)||0)),order,elapsed:0}
    if(!done&&!a.some(v=>v!=null))continue
    await storeAttempt(db,user,d,payload,done,'legacy-'+sid+'-'+j,now()-100000+100*j);imported++
   }
  }
  return json({imported})
 }
 if(path==='/api/import'&&method==='POST'){
  if(user!=='kundan')return fail('Only Kundan can add to the shared question bank',403)
  const raw=await req.text();if(raw.length>1400000)return fail('JSON file is too large',413)
  let d;try{d=JSON.parse(raw)}catch{return fail('Invalid JSON')}
  const problem=validate(d);if(problem)return fail(problem)
  if(Object.hasOwn(BANK,d.setId))return fail('Set ID already exists; choose a unique ID',409)
  d.chapter=chapterName(d)
  d.marking={correct:2,incorrect:-.667,skipped:0}
  d.questions=d.questions.map((q,i)=>({...q,number:i+1,sourceType:q.sourceType==='pyq'?'user-provided-pyq':'user-provided',format:q.format||'Mixed',negative:!!q.negative,reference:typeof q.reference==='string'&&q.reference.startsWith('https://')?q.reference:null}))
  const inserted=await db.prepare('INSERT OR IGNORE INTO extra_sets(set_id,payload,created_at) VALUES(?,?,?)').bind(d.setId,JSON.stringify(d),now()).run()
  if(!inserted.meta.changes)return fail('Set ID already exists; choose a unique ID',409)
  return json({set:meta(d)},201)
 }
 if(path.startsWith('/api/attempt/')){
  const attemptId=path.slice('/api/attempt/'.length),row=await getAttempt(db,user,attemptId);if(!row)return fail('Attempt not found',404)
  const d=await getSet(db,row.set_id,user);if(!d)return fail('Set not found',404)
  if(method==='GET')return json({attempt:rowView(row),set:questionView(d,!!row.submitted_at)})
  if(method==='PUT'){
   if(row.submitted_at)return fail('Attempt already submitted',409)
   let b=await req.json(),p=sanitizePayload(d,b,JSON.parse(row.payload));if(!p)return fail('Invalid attempt data')
   let r=b.submit?score(d,p.answers):null
   let res=await db.prepare('UPDATE test_attempts SET payload=?,updated_at=?,submitted_at=?,result=? WHERE id=? AND username=? AND submitted_at IS NULL').bind(JSON.stringify(p),now(),r?now():null,r?JSON.stringify(r):null,attemptId,user).run()
   if(res.meta.changes===0)return fail('Attempt already submitted',409)
   const saved=await getAttempt(db,user,attemptId)
   return json({attempt:rowView(saved),...(b.submit?{set:questionView(d,true)}:{})})
  }
 }
 if(path.startsWith('/api/download/')&&method==='GET'){
  const setId=path.slice('/api/download/'.length).replace(/\.json$/,'')
  if(user!=='kundan')return fail('Ask Kundan for the source question bank',403)
  let d=await getSet(db,setId,user);if(!d)return fail('Set not found',404)
  return new Response(JSON.stringify(d,null,2),{headers:{'content-type':'application/json; charset=utf-8','content-disposition':'attachment; filename="'+setId+'.json"','cache-control':'no-store'}})
 }
 return fail('API route not found',404)
}
export default {async fetch(req,env){try{return await route(req,env)}catch(e){console.error('Study API error',e.message);return fail('Unable to complete request. Please retry.',500)}}}
