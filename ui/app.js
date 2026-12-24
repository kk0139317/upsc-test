const root=document.querySelector('#root'),dialog=document.querySelector('#dialog'),dc=document.querySelector('#dialogContent')
let me=null,catalog=null,view='Overview',subject='',chapter='',filter='all',search='',exam=null,reviewFilter='all',timer=null,startAt=0,elapsedBase=0,saveTimer=null,saveQueue=Promise.resolve(),pending=0,dirty=false,toastTimer=null
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const fixed=n=>Number(n??0).toFixed(3),pct=n=>n==null?'—':Number(n).toFixed(1)+'%',date=n=>new Date(n).toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'})
const all=(q,selector)=>Array.from(q.querySelectorAll(selector))
function pop(s){let e=document.querySelector('#toast');e.textContent=s;e.style.display='block';clearTimeout(toastTimer);toastTimer=setTimeout(()=>e.style.display='none',4500)}
let browserApi
async function fetchApi(path,method,data,keepalive=false){
 const request=new Request(location.origin+'/api/'+path,{method,headers:data===undefined?{}:{'Content-Type':'application/json'},body:data===undefined?undefined:JSON.stringify(data),credentials:'same-origin',cache:'no-store',keepalive})
 if(!browserApi){
  const response=await fetch(request.clone())
  if(response.headers.get('x-study-storage')!=='browser')return response
  browserApi=import('/study-browser/api.js').catch(error=>{browserApi=null;throw error})
 }
 try{return await (await browserApi).browserFetch(request)}catch{
  return Response.json({error:'Unable to access progress storage in this browser.'},{status:503})
 }
}
async function api(path,method='GET',data){
 const r=await fetchApi(path,method,data)
 let v=await r.json().catch(()=>({error:'Server unavailable'}))
 if(!r.ok){let er=new Error(v.error||'Request failed');er.status=r.status;throw er}
 return v
}
const action=(name,value='')=>'data-act="'+name+'" data-value="'+esc(value)+'"'
const button=(label,name,value,cls='')=>'<button class="btn '+cls+'" '+action(name,value)+'>'+esc(label)+'</button>'
function bilingual(x){return esc(x.en)+'<span class="bilingual" lang="hi">'+esc(x.hi)+'</span>'}
function login(error=''){
 root.innerHTML='<div class="login"><div class="login-visual"><div class="brand"><div class="logo">S</div><div><strong>Study & Revision</strong><small>UPSC CSE 2027</small></div></div><h1>Prepare with purpose.</h1><p>A dedicated workspace for testing constitutional knowledge, reviewing mistakes and tracking mastery.</p><div class="login-metrics"><div><strong>2,000</strong><small>Polity questions</small></div><div><strong>20</strong><small>Full-length sets</small></div><div><strong>2</strong><small>Study profiles</small></div></div></div><div class="login-form"><div class="login-panel"><div class="eyebrow" style="color:var(--primary)">Personal study dashboard</div><h2>Welcome back</h2><p>Sign in with your study account to continue your preparation.</p><form id="loginForm"><label for="username">Username</label><input id="username" name="username" autocomplete="username" placeholder="Enter username" required><label for="password">Password</label><input id="password" name="password" type="password" autocomplete="current-password" placeholder="Enter password" required><button type="submit" class="btn primary">Sign in</button><div id="loginError" class="login-error">'+esc(error)+'</div></form><div class="line-sep"></div><div class="foot-note">Your attempts and progress are saved to your own profile. English and हिन्दी questions, timed practice and review are built in.</div></div></div></div>'
 document.querySelector('#loginForm').addEventListener('submit',async e=>{e.preventDefault();let btn=e.currentTarget.querySelector('button');btn.disabled=true;btn.textContent='Signing in…';try{let v=await api('login','POST',{username:document.querySelector('#username').value,password:document.querySelector('#password').value});me=v.profile;await loadDashboard(true)}catch(err){document.querySelector('#loginError').textContent=err.message;btn.disabled=false;btn.textContent='Sign in'}})
}
function setList(){return catalog.sets.filter(x=>x.setId!=='legacy-c')}
function subjects(){
 return [...new Map(setList().map(set=>[set.subjectId,set])).values()].sort((a,b)=>a.subject.localeCompare(b.subject))
}
function chapterGroups(sets){
 const groups=new Map()
 for(const set of sets){
  const name=set.chapter||'Merged',key=name.toLowerCase()
  if(!groups.has(key))groups.set(key,{key,name,sets:[]})
  groups.get(key).sets.push(set)
 }
 return [...groups.values()].sort((a,b)=>Number(a.key==='merged')-Number(b.key==='merged')||a.name.localeCompare(b.name,undefined,{numeric:true}))
}
function options(items,selected){
 return items.map(([value,label])=>'<option value="'+esc(value)+'"'+(value===selected?' selected':'')+'>'+esc(label)+'</option>').join('')
}
function subjectOptions(){return subjects().map(s=>[s.subjectId,s.subject])}
function listFor(sid){return catalog.progress.filter(p=>p.setId===sid)}
function firstFor(sid){return listFor(sid).find(p=>p.result)}
function bestFor(sid){return listFor(sid).filter(p=>p.result).sort((a,b)=>b.result.marks-a.result.marks)[0]}
function draftFor(sid){return listFor(sid).filter(p=>!p.submittedAt).at(-1)}
function totals(){
 let sets=setList(),completed=sets.filter(s=>firstFor(s.setId)),attempts=completed.map(s=>firstFor(s.setId)),r=attempts.reduce((a,p)=>{let v=p.result;a.correct+=v.correct;a.wrong+=v.wrong;a.skip+=v.skipped;a.marks+=v.marks;a.total+=v.total;return a},{correct:0,wrong:0,skip:0,marks:0,total:0})
 let mastery=sets.filter(s=>bestFor(s.setId)?.result.correct===s.count).length
 return {...r,totalSets:sets.length,bank:sets.reduce((a,s)=>a+s.count,0),completed:completed.length,mastery,attempts,questions:attempts.reduce((n,p)=>n+p.result.total/2,0),accuracy:r.correct+r.wrong?100*r.correct/(r.correct+r.wrong):null}
}
function nav(){
 const items=[['Overview','▦'],['Question bank','▤'],['Attempt history','◷'],['Performance','▥'],...(me.admin?[['Import JSON','⇧']]:[])]
 let t=totals()
 return '<aside class="side" id="sidebar"><div class="brand"><div class="logo">S</div><div><strong>Study & Revision</strong><small>CSE 2027</small></div></div><div><p class="nav-title">Workspace</p><nav class="nav">'+items.map(([n,ico])=>'<button class="'+(view===n?'active':'')+'" '+action('nav',n)+'><span class="nav-icon">'+ico+'</span>'+n+'</button>').join('')+'</nav></div><div><p class="nav-title">Subjects</p><nav class="nav">'+subjects().map(s=>'<button class="'+(view==='Question bank'&&subject===s.subjectId?'active':'')+'" '+action('subject',s.subjectId)+'><span class="nav-icon">▣</span>'+esc(s.subject)+'</button>').join('')+'</nav></div><div class="side-bottom"><div class="side-box"><small>Mastery progress</small><h3>'+t.mastery+' / '+t.totalSets+' sets</h3><div class="bar"><span style="width:'+100*t.mastery/Math.max(1,t.totalSets)+'%"></span></div><small>All questions correct on a retake</small></div><div class="profile"><div class="avatar">'+esc(me.name[0])+'</div><div><b>'+esc(me.name)+'</b><small>'+ (me.admin?'Administrator':'Learner')+'</small></div><button class="logout" title="Sign out" '+action('logout')+'>Exit</button></div></div></aside>'
}
function title(h,p){return '<div class="head"><h1>'+esc(h)+'</h1><p>'+esc(p)+'</p></div>'}
function stat(icon,label,value,desc){return '<div class="stat"><div class="row"><label>'+esc(label)+'</label><span class="stat-icon">'+icon+'</span></div><strong>'+esc(value)+'</strong><small>'+esc(desc)+'</small></div>'}
function progressCard(s){
 const d=draftFor(s.setId),f=firstFor(s.setId),best=bestFor(s.setId),cleared=best?.result.correct===s.count
 const status=cleared?'Mastered':d?'In progress':f?'Completed':'Ready'
 let n=d?d.answered:f?s.count:0
 return '<div class="set"><div class="row"><div class="subject-icon">▤</div><span class="pill '+(cleared?'green':d?'amber':f?'blue':'')+'">'+status+'</span></div><div><h3>'+esc(s.title)+'</h3><small>'+esc(s.subject)+' · '+s.count+' questions · '+s.durationMinutes+' min</small></div><div class="bar"><span style="width:'+100*n/s.count+'%"></span></div><div class="row"><small>'+(d?n+' answered':f?'First: '+fixed(f.result.marks)+'/'+f.result.total:'Not attempted')+'</small><small>'+ (best?'Best '+pct(best.result.accuracy):s.pyq?s.pyq+' PYQs':'Original')+'</small></div><div class="row">'+button(d?'Resume':f?'Retake':'Start test','start',s.setId,'primary')+(f?button('Review','review',best.id,'small'):'')+(me.admin?'<a class="btn small" href="/api/download/'+esc(s.setId)+'.json" title="Download question JSON">JSON</a>':'')+'</div></div>'
}
function overview(){
 let t=totals(),sets=setList(),current=sets.find(s=>draftFor(s.setId))||sets.find(s=>!firstFor(s.setId))||sets[0],recent=catalog.progress.filter(p=>p.result).slice(-6)
 let chart=recent.length?'<div class="chart">'+recent.map(p=>'<div class="chart-col"><b>'+pct(p.result.accuracy)+'</b><div class="chart-bar" style="height:'+Math.max(3,p.result.accuracy||0)+'%"></div><div class="chart-label">'+esc(p.setId.replace('polity-','Set '))+'</div></div>').join('')+'</div>':'<div class="empty">Complete a test to see your accuracy trend.</div>'
 let history=catalog.progress.filter(p=>p.result).slice().reverse().slice(0,5)
 let arch=me.admin?'<div class="card"><div class="row"><h2>Earlier diagnostic</h2><span class="pill">Archived</span></div><div class="tablewrap"><table><thead><tr><th>Block</th><th>Score</th><th>Accuracy</th></tr></thead><tbody>'+catalog.baseline.map(x=>'<tr><td>'+esc(x.title)+'</td><td>'+fixed(x.marks)+' / '+x.total+'</td><td>'+pct(100*x.correct/(x.correct+x.wrong))+'</td></tr>').join('')+'<tr><td>GT-01-C</td><td>'+ (firstFor('legacy-c')?fixed(firstFor('legacy-c').result.marks)+' / 40':'Score unavailable')+'</td><td>'+ (firstFor('legacy-c')?pct(firstFor('legacy-c').result.accuracy):'—')+'</td></tr></tbody></table></div><div class="row" style="margin-top:12px">'+button('Open Block C','start','legacy-c','small')+button('Recover old browser progress','migrate','','small')+'</div></div>':''
 return title('Welcome, '+me.name,'Your UPSC preparation workspace · Track every attempt and revise your weak areas.')+'<div class="hero"><div><span class="eyebrow">Next recommended test</span><h2>'+esc(current?.title||'Add a subject')+'</h2><p>'+ (current?esc(current.subject)+' · '+current.count+' questions · '+current.durationMinutes+' minutes. Your first attempt is preserved for honest analysis.':'Import a JSON test to begin.')+'</p>'+ (current?button(draftFor(current.setId)?'Resume test':'Start test','start',current.setId,'primary'):button('Question bank','nav','Question bank','primary'))+'</div><div class="hero-art" style="--p:'+100*t.questions/Math.max(1,t.bank)+'%"><div><strong>'+Math.round(100*t.questions/Math.max(1,t.bank))+'%</strong><span>Bank attempted</span></div></div></div><div class="stats">'+stat('▤','Question bank',t.bank.toLocaleString('en-IN'),t.totalSets+' full sets')+stat('◷','Completed sets',t.completed+'/'+t.totalSets,t.questions+' unique questions in submitted sets')+stat('◎','First-attempt accuracy',pct(t.accuracy),t.correct+' correct · '+t.wrong+' wrong')+stat('★','Mastered sets',t.mastery+'/'+t.totalSets,'100/100 on any submitted attempt')+'</div><div class="two"><div class="card"><div class="row"><h2>Accuracy trend</h2>'+button('Performance','nav','Performance','small')+'</div>'+chart+'<p class="subtle">Recent submitted attempts, including retakes. First-attempt metrics stay separate.</p></div><div class="card"><div class="row"><h2>Revision targets</h2><span class="pill green">CSE 2027</span></div><div class="topic"><div class="row"><b>Accuracy target</b><small>'+pct(t.accuracy)+' / 90%</small></div><div class="bar"><span style="width:'+Math.min(100,(t.accuracy||0)/90*100)+'%"></span></div></div><div class="topic"><div class="row"><b>Net score target</b><small>'+pct(t.total?100*t.marks/t.total:null)+' / 80%</small></div><div class="bar"><span style="width:'+Math.max(0,Math.min(100,t.total?100*t.marks/t.total/80*100:0))+'%"></span></div></div><p class="subtle">Retake with reshuffled answers after reviewing all mistakes.</p></div></div><div class="row"><h2 class="section-title">Continue studying</h2>'+button('View all sets','nav','Question bank','small')+'</div><div class="card-grid">'+sets.slice(0,3).map(progressCard).join('')+'</div><div class="two" style="margin-top:20px"><div class="card"><div class="row"><h2>Recent activity</h2>'+button('All history','nav','Attempt history','small')+'</div>'+(history.length?history.map(p=>'<div class="row"><div><b>'+esc(catalog.sets.find(x=>x.setId===p.setId)?.title||p.setId)+'</b><div class="subtle">'+date(p.submittedAt)+' · '+fixed(p.result.marks)+' / '+p.result.total+'</div></div>'+button('Review','review',p.id,'small')+'</div>').join(''):'<div class="empty">No submitted tests yet.</div>')+'</div>'+arch+'</div>'
}
function matchesStatus(set){
 if(filter==='ready')return !firstFor(set.setId)&&!draftFor(set.setId)
 if(filter==='progress')return !!draftFor(set.setId)
 if(filter==='complete')return !!firstFor(set.setId)
 if(filter==='mastered')return bestFor(set.setId)?.result.correct===set.count
 return true
}
function bankChapterOptions(){
 const chapters=chapterGroups(setList().filter(set=>!subject||set.subjectId===subject))
 return options([['','All chapters'],...chapters.map(group=>[group.key,group.name])],chapter)
}
function bankResults(){
 const term=search.trim().toLowerCase()
 const matches=setList().filter(set=>{
  const name=set.chapter||'Merged'
  return (!subject||set.subjectId===subject)&&(!chapter||name.toLowerCase()===chapter)&&
   (!term||[set.title,set.subject,name].some(value=>value.toLowerCase().includes(term)))&&matchesStatus(set)
 })
 if(!matches.length)return '<div class="empty">No sets match these filters.</div>'
 const sections=subjects().flatMap(({subjectId,subject:subjectName})=>{
  const groups=chapterGroups(matches.filter(set=>set.subjectId===subjectId))
  if(!groups.length)return []
  const heading=subject?'h2':'h3'
  return '<section class="bank-subject">'+(subject?'':'<h2>'+esc(subjectName)+'</h2>')+groups.map(group=>
   '<section class="bank-chapter"><'+heading+' class="section-title">'+esc(group.name)+'</'+heading+'><div class="card-grid">'+group.sets.map(progressCard).join('')+'</div></section>'
  ).join('')+'</section>'
 })
 return '<div class="subtle">'+matches.length+' '+(matches.length===1?'set':'sets')+' available</div>'+sections.join('')
}
function bankView(){
 const statuses=[['all','All statuses'],['ready','Ready'],['progress','In progress'],['complete','Completed'],['mastered','Mastered']]
 return title('Question bank','Choose a subject and chapter to find a practice set.')+
  '<div class="toolbar bank-toolbar"><label>Subject<select id="subjectFilter">'+options([['','All subjects'],...subjectOptions()],subject)+'</select></label>'+
  '<label>Chapter<select id="chapterFilter">'+bankChapterOptions()+'</select></label>'+
  '<label>Status<select id="statusFilter">'+options(statuses,filter)+'</select></label>'+
  '<label class="bank-search">Search<input id="searchSets" placeholder="Search sets" value="'+esc(search)+'"></label>'+
  (me.admin?button('Import new set','nav','Import JSON','primary'):'')+'</div><div id="bankResults">'+bankResults()+'</div>'
}
function historyView(){
 let p=catalog.progress.filter(x=>x.result).slice().reverse()
 return title('Attempt history','Every submission is saved with its own score, explanations and answer sequence.')+'<div class="card tablewrap">'+(p.length?'<table><thead><tr><th>Test</th><th>Attempt</th><th>Date</th><th>Correct</th><th>Wrong</th><th>Skipped</th><th>Score</th><th>Accuracy</th><th></th></tr></thead><tbody>'+p.map(x=>{let i=listFor(x.setId).filter(z=>z.result).findIndex(z=>z.id===x.id);return '<tr><td class="wrap">'+esc(catalog.sets.find(s=>s.setId===x.setId)?.title||x.setId)+'</td><td><span class="pill '+(i===0?'blue':'')+'">'+(i===0?'First':'Retake '+i)+'</span></td><td>'+date(x.submittedAt)+'</td><td>'+x.result.correct+'</td><td>'+x.result.wrong+'</td><td>'+x.result.skipped+'</td><td>'+fixed(x.result.marks)+' / '+x.result.total+'</td><td>'+pct(x.result.accuracy)+'</td><td>'+button('Review','review',x.id,'small')+'</td></tr>'}).join('')+'</tbody></table>':'<div class="empty">You have no submitted attempts. Start a test to build your history.</div>')+'</div>'
}
function topicsFrom(results){let topic={};for(let p of results){let r=p.result||p;for(let [k,v] of Object.entries(r.topics||{})){let x=topic[k]||={total:0,correct:0,wrong:0,skipped:0};for(let s of Object.keys(x))x[s]+=v[s]}}return Object.entries(topic).sort((a,b)=>(a[1].correct/Math.max(1,a[1].total-a[1].skipped))-(b[1].correct/Math.max(1,b[1].total-b[1].skipped)))}
function topicRows(results){let a=topicsFrom(results);return a.length?a.map(([k,x])=>{let n=x.correct+x.wrong,v=n?100*x.correct/n:null,m=x.total<3?'Insufficient evidence':n===0?'Unattempted':v>=90?'Mastered':v>=80?'Strong':v>=65?'Moderate':v>=50?'Weak':'Critical';return '<div class="topic"><div class="row"><b>'+esc(k)+'</b><small>'+x.correct+'/'+n+' attempted · '+x.skipped+' skipped · '+pct(v)+' · '+m+'</small></div><div class="bar"><span class="'+(v<65?'weak':v<80?'medium':'')+'" style="width:'+(v||0)+'%"></span></div></div>'}).join(''):'<div class="empty">Submit a test to see your topic strengths and weaknesses.</div>'}
function performance(){
 let t=totals()
 return title('Performance analysis','First attempts only. Retake scores are available separately in attempt history.')+'<div class="stats">'+stat('◎','Accuracy',pct(t.accuracy),'Attempted questions')+stat('▥','Net marks',fixed(t.marks)+' / '+t.total,'+2 / −0.667 / 0')+stat('✓','Correct',t.correct,'First-attempt answers')+stat('×','Incorrect / skipped',t.wrong+' / '+t.skip,'Review your mistakes')+'</div><div class="card"><h2>Topic mastery</h2><p class="subtle">Lowest accuracy first. Fewer than three questions are marked insufficient evidence.</p>'+topicRows(t.attempts)+'</div>'
}
function importView(){
 return title('Import question set','Choose where to put your sets, then upload one JSON file per set.')+
  '<div class="card"><form id="importForm"><div class="import-fields">'+
  '<label>Subject<select class="field" name="subject">'+importSubjectOptions('')+'</select></label>'+
  '<label>Chapter<select class="field" name="chapter">'+importChapterOptions('')+'</select></label></div>'+
  '<fieldset class="import-fields" name="newSubject" hidden disabled><legend>New subject</legend>'+
  '<label>Subject name<input class="field" name="subjectName" maxlength="120" required></label>'+
  '<label>Hindi subject name (optional)<input class="field" name="subjectHi" maxlength="120"></label></fieldset>'+
  '<fieldset class="import-fields" name="newChapter" hidden disabled><legend>New chapter</legend>'+
  '<label>Chapter name<input class="field" name="chapterName" maxlength="120" required></label></fieldset>'+
  '<div class="import-box"><label for="fileImport">Question-bank JSON files</label><br><input type="file" id="fileImport" name="files" accept=".json,application/json" multiple required>'+
  '<div><button class="btn primary" type="submit">Validate and import</button></div><p id="importStatus" class="subtle" role="status"></p></div></form>'+
  '<div class="row">'+button('Get schema template','template','','small')+button('Download complete example','download','polity-01','small')+'</div>'+
  '<div class="file-note"><p class="subtle">Each set needs a unique set ID and 100 bilingual questions. Sets without a chapter go to Merged.</p></div></div>'
}
function renderDashboard(){
 stopTimer();exam=null
 const body=view==='Question bank'?bankView():view==='Attempt history'?historyView():view==='Performance'?performance():view==='Import JSON'?importView():overview()
 root.innerHTML='<div class="layout">'+nav()+'<div class="main"><header class="topbar"><div class="row">'+button('☰','menu','','mobile-menu small')+'<div class="crumb">'+esc(view)+'</div></div><div class="row"><span class="online"><span class="dot"></span> '+(browserApi?'Progress saved in this browser':'Progress synced')+'</span><div class="avatar">'+esc(me.name[0])+'</div><b>'+esc(me.name)+'</b></div></header><main class="content">'+body+'</main></div></div>'
 if(view==='Question bank'){
  const updateResults=()=>document.querySelector('#bankResults').innerHTML=bankResults()
  const chapterSelect=document.querySelector('#chapterFilter')
  document.querySelector('#subjectFilter').addEventListener('change',e=>{
   subject=e.target.value;chapter=''
   chapterSelect.innerHTML=bankChapterOptions()
   for(const item of all(root,'#sidebar [data-act="subject"]'))item.classList.toggle('active',item.dataset.value===subject)
   updateResults()
  })
  chapterSelect.addEventListener('change',e=>{chapter=e.target.value;updateResults()})
  document.querySelector('#statusFilter').addEventListener('change',e=>{filter=e.target.value;updateResults()})
  document.querySelector('#searchSets').addEventListener('input',e=>{search=e.target.value;updateResults()})
 }
 if(view==='Import JSON'){
  const form=document.querySelector('#importForm')
  form.elements.subject.addEventListener('change',()=>updateImportSubject(form))
  form.elements.chapter.addEventListener('change',()=>toggleImportFields(form.elements.newChapter,form.elements.chapter.value==='+'))
  form.addEventListener('submit',e=>{e.preventDefault();importFiles(form).catch(error=>pop(error.message))})
 }
}
async function loadDashboard(auto=false){
 if(auto&&me.admin)await migrate(false)
 catalog=await api('catalog');renderDashboard()
}
async function migrate(manual=true){
 try{
  const read=k=>{try{return JSON.parse(localStorage.getItem(k))}catch{return null}},c=read('kundanGT01Cv1'),full=read('polityFT01v1')
  if(!c&&!full){if(manual)pop('No previous attempt data exists in this browser.');return}
  const r=await api('import-legacy','POST',{c,full});if(manual||r.imported)pop(r.imported?r.imported+' previous attempts recovered':'Previous attempts already recovered or unavailable.')
  if(manual)await loadDashboard()
 }catch(e){if(manual)pop(e.message)}
}
function stopTimer(){clearInterval(timer);timer=null}
function elapsed(){return elapsedBase+Math.max(0,Math.floor((Date.now()-startAt)/1000))}
function clock(sec){let neg=sec<0,n=Math.abs(sec);return (neg?'+':'')+String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')}
function timerTick(){if(!exam||exam.attempt.submittedAt)return;let e=elapsed(),t=exam.set.durationMinutes*60-e,el=document.querySelector('#timer');if(el){el.textContent=clock(t);el.classList.toggle('over',t<0)}if(e%15===0)queueSave(false)}
function localKey(){return 'study-draft-'+me.username+'-'+exam.attempt.id}
function statePayload(){return {...exam.attempt.payload,elapsed:elapsed()}}
function cacheDraft(){try{localStorage.setItem(localKey(),JSON.stringify({...statePayload(),cachedAt:Date.now()}))}catch{}}
function syncLabel(v){let e=document.querySelector('#syncLabel');if(e)e.textContent=v}
function queueSave(immediate=false){
 if(!exam||exam.attempt.submittedAt)return
 dirty=true;cacheDraft();syncLabel('Saving…');clearTimeout(saveTimer)
 if(immediate)return flushSave()
 saveTimer=setTimeout(()=>flushSave().catch(()=>{}),450)
}
function flushSave(){
 clearTimeout(saveTimer);if(!exam||exam.attempt.submittedAt)return Promise.resolve()
 const attemptId=exam.attempt.id,p=statePayload()
 dirty=false;pending++
 saveQueue=saveQueue.catch(()=>{}).then(async()=>{try{await api('attempt/'+attemptId,'PUT',p);if(exam?.attempt.id===attemptId&&!dirty)syncLabel('Saved to profile')}catch(e){if(exam?.attempt.id===attemptId){dirty=true;syncLabel('Offline · draft saved locally')}throw e}finally{pending--}})
 return saveQueue
}
async function enter(setId,attemptId=null){
 const data=attemptId?await api('attempt/'+attemptId):await api('start','POST',{setId})
 stopTimer();dirty=false;exam=data;reviewFilter='all'
 if(!exam.attempt.submittedAt){
  try{let draft=JSON.parse(localStorage.getItem(localKey()));if(draft?.cachedAt>exam.attempt.updatedAt&&draft.answers.length===exam.set.count){exam.attempt.payload={...exam.attempt.payload,answers:draft.answers,flags:draft.flags,position:draft.position,elapsed:draft.elapsed};dirty=true}}catch{}
  elapsedBase=exam.attempt.payload.elapsed||0;startAt=Date.now();timer=setInterval(timerTick,1000)
 }else{elapsedBase=0;startAt=Date.now()}
 renderExam()
 if(dirty&&!exam.attempt.submittedAt)queueSave()
}
function matching(){let {attempt,set}=exam,p=attempt.payload
 return set.questions.map((_,i)=>i).filter(i=>reviewFilter==='all'||(reviewFilter==='missed'?attempt.result.status[i]!=='correct':reviewFilter==='flagged'?p.flags[i]:reviewFilter==='blank'?p.answers[i]==null:reviewFilter==='pyq'?['pyq','user-provided-pyq'].includes(set.questions[i].sourceType):reviewFilter.startsWith('topic:')?set.questions[i].topic===reviewFilter.slice(6):true))
}
function questionNumber(q,i){return q.number||i+1}
function renderExam(){
 if(!exam)return
 let {set,attempt}=exam,d=!!attempt.submittedAt,p=attempt.payload,idx=p.position,q=set.questions[idx],n=set.count,r=attempt.result,a=p.answers[idx],done=p.answers.filter(v=>v!=null).length,ls=matching(),pos=ls.indexOf(idx),flagged=p.flags.filter(Boolean).length
 const questionLabel=q.sourceType==='pyq'?'UPSC PYQ '+q.year:q.sourceType==='user-provided-pyq'?'Imported · PYQ label unverified':q.sourceType==='user-provided'?'Imported question':'Original'
 const filterButton=(label,key)=>'<button class="btn small '+(reviewFilter===key?'active':'')+'" '+action('reviewFilter',key)+'>'+label+'</button>'
 let result=d?'<div class="card review-banner"><div class="row"><div><div class="subtle">Submitted score</div><strong>'+fixed(r.marks)+' / '+r.total+'</strong></div><div><b>'+r.correct+' correct · '+r.wrong+' wrong · '+r.skipped+' skipped</b><div class="subtle">Accuracy '+pct(r.accuracy)+' · Net '+pct(100*r.marks/r.total)+'</div></div>'+button('Retake · shuffle options','retake',set.setId,'primary')+'</div><details><summary>Topic-wise result</summary>'+topicRows([r])+'</details></div>':''
 root.innerHTML='<header class="exam-head"><div class="row"><div class="row">'+button('Dashboard','leave','','small')+'<div><h2>'+esc(set.title)+'</h2><div class="subtle">'+esc(set.subject)+' · '+(d?'Answer review':done+' / '+n+' answered')+'</div></div></div><div class="row">'+(d?'<span class="pill green">Submitted</span>':'<span class="online" id="syncLabel">'+(dirty?'Saving…':'Saved to profile')+'</span><span id="timer" class="timer">'+clock(set.durationMinutes*60-elapsed())+'</span>'+button('Submit test','askSubmit','','primary'))+'</div></div></header><main class="exam-main">'+result+'<div class="exam-layout"><article class="question"><div class="row"><div class="tag">Question '+questionNumber(q,idx)+(q.legacyNumber?' (previous Q'+q.legacyNumber+')':'')+' · '+esc(questionLabel)+'</div>'+(d?'<span class="pill '+(r.status[idx]==='correct'?'green':r.status[idx]==='wrong'?'red':'')+'">'+esc(q.topic)+' · '+r.status[idx]+'</span>':button(p.flags[idx]?'★ Flagged':'☆ Flag for review','flag','',p.flags[idx]?'flag-on small':'small'))+'</div><h2>'+bilingual(q.question)+'</h2>'+p.order[idx].map((c,j)=>'<button '+(d?'disabled':action('answer',c))+' class="option '+(d?(q.answer===c?'right':a===c?'wrong':''):a===c?'selected':'')+'" aria-pressed="'+(a===c)+'"><span class="letter">'+'ABCD'[j]+'</span><span>'+bilingual(q.options[c])+(d?(q.answer===c?'<b> · Correct</b>':'')+(a===c?' · Your answer':''):'')+'</span></button>').join('')+(d?'<div class="explanation"><h3>'+ (r.status[idx]==='correct'?'Correct · +2':r.status[idx]==='wrong'?'Incorrect · −0.667':'Skipped · 0')+'</h3>'+bilingual(q.explanation)+(q.reference&&/^https:\/\//.test(q.reference)?'<p><a href="'+esc(q.reference)+'" target="_blank" rel="noopener">Source reference</a></p>':'')+'</div>':'')+'<footer class="row"><button class="btn" '+action('move',ls[pos-1])+' '+(pos<=0?'disabled':'')+'>Previous</button>'+(d?'':button('Clear answer','clear','','small'))+(pos+1<ls.length?button(d||a!=null?'Next question':'Skip question','move',ls[pos+1],'primary'):d?button('All questions','reviewFilter','all','primary'):button('Finish test','askSubmit','','primary'))+'</footer></article><aside class="card"><div class="row"><h3>'+(d?'Review navigator':'Question navigator')+'</h3><span class="pill">'+(d?ls.length+' shown':done+'/'+n)+'</span></div><div class="bar"><span style="width:'+100*(d?r.correct:done)/n+'%"></span></div><div class="filter" style="margin-top:12px">'+(d?filterButton('All','all')+filterButton('Wrong & skipped','missed')+filterButton('Flagged','flagged')+filterButton('PYQs','pyq'):'<button class="btn small" '+action('jump','blank')+'>Blank '+(n-done)+'</button><button class="btn small" '+action('jump','flagged')+'>Flagged '+flagged+'</button>')+'</div><div class="palette">'+ls.map(i=>'<button class="qnav '+(d?r.status[i]:p.answers[i]!=null?'answered':'')+(idx===i?' current':'')+(p.flags[i]?' flagged':'')+'" '+action('move',i)+' aria-label="Question '+questionNumber(set.questions[i],i)+'">'+questionNumber(set.questions[i],i)+'</button>').join('')+'</div><div class="legend"><span><i class="green"></i> '+(d?'Correct':'Answered')+'</span><span><i class="gold"></i> Flagged</span><span><i></i> Unanswered</span></div>'+(d?'<div class="line-sep"></div>'+button('Export result summary','copyResult','','small'):'<p class="subtle">+2 correct · −0.667 wrong · 0 skipped. Timer continues while you are in the test; overtime is allowed.</p>')+'</aside></div></main>'
}
function changeQuestion(i){if(!exam||!Number.isInteger(i)||i<0||i>=exam.set.count)return;exam.attempt.payload.position=i;if(!exam.attempt.submittedAt)queueSave();renderExam();window.scrollTo(0,0)}
function setReviewFilter(v){let before=reviewFilter;reviewFilter=v;let ls=matching();if(!ls.length){reviewFilter=before;pop('No questions in this filter');return}changeQuestion(ls[0])}
function askSubmit(){let p=exam.attempt.payload,n=exam.set.count,done=p.answers.filter(v=>v!=null).length;dc.innerHTML='<h2>Submit this test?</h2><p>'+done+' answered · '+(n-done)+' skipped · '+p.flags.filter(Boolean).length+' flagged</p><p class="subtle">Blank answers will be scored as zero. Your original submission will be saved, and explanations will become visible.</p><div class="row">'+button('Keep working','closeDialog','','quiet')+button('Confirm submission','submit','','primary')+'</div>';dialog.showModal()}
async function submit(){
 let btn=dc.querySelector('[data-act="submit"]');btn.disabled=true;btn.textContent='Submitting…'
 clearTimeout(saveTimer)
 try{await saveQueue.catch(()=>{});let data=await api('attempt/'+exam.attempt.id,'PUT',{...statePayload(),submit:true});try{localStorage.removeItem(localKey())}catch{};exam=data;exam.attempt.payload.position=0;dirty=false;stopTimer();reviewFilter='all';dialog.close();renderExam();window.scrollTo(0,0);pop('Test submitted. Your score is saved.')}catch(e){btn.disabled=false;btn.textContent='Confirm submission';pop(e.message)}
}
async function leave(){if(exam&&!exam.attempt.submittedAt){try{await flushSave()}catch{pop('Server save failed. A local draft remains in this browser.');return}}stopTimer();exam=null;dirty=false;await loadDashboard()}
function copyResult(){
 let {attempt,set}=exam,r=attempt.result
 let txt=set.title+' | '+r.correct+' correct, '+r.wrong+' wrong, '+r.skipped+' skipped | '+fixed(r.marks)+'/'+r.total+' | '+pct(r.accuracy)+'\n'+set.questions.map((q,i)=>q.id+' '+r.status[i]+' · '+q.topic+' · selected '+(attempt.payload.answers[i]==null?'skip':attempt.payload.answers[i]+1)+' / correct '+(q.answer+1)).join('\n')
 navigator.clipboard.writeText(txt).then(()=>pop('Result summary copied')).catch(()=>{let b=new Blob([txt],{type:'text/plain'});download(b,'result-'+set.setId+'.txt')})
}
function download(b,name){let a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
function importSubjectOptions(selected){
 return options([['','Use subject from JSON'],...subjectOptions(),['+','Create subject']],selected)
}
function importChapterOptions(subjectId,selected=''){
 const existing=chapterGroups(setList().filter(set=>set.subjectId===subjectId)).filter(group=>group.key!=='merged')
 return options([['','Use chapter from JSON'],['merged','Merged'],...existing.map(group=>['chapter:'+group.name,group.name]),['+','Create chapter']],selected)
}
function toggleImportFields(fields,show){fields.hidden=!show;fields.disabled=!show}
function updateImportSubject(form,selectedChapter){
 const fields=form.elements
 toggleImportFields(fields.newSubject,fields.subject.value==='+')
 fields.chapter.innerHTML=importChapterOptions(fields.subject.value,selectedChapter)
 toggleImportFields(fields.newChapter,fields.chapter.value==='+')
}
function importPlacement(form){
 const fields=form.elements,placement={}
 const available=subjects()
 const existing=available.find(set=>set.subjectId===fields.subject.value)
 if(existing){
  Object.assign(placement,{subjectId:existing.subjectId,subject:existing.subject,subjectHi:existing.subjectHi})
 }else if(fields.subject.value==='+'){
  const name=fields.subjectName.value.trim()
  if(!name)throw Error('Enter a subject name.')
  if(available.some(set=>set.subject.toLowerCase()===name.toLowerCase()))throw Error('This subject already exists. Select it from the list.')
  const slug=name.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,60)
  const occupied=available.some(set=>set.subjectId===slug)
  const subjectId=slug.length>1&&!occupied?slug:(slug.slice(0,50)||'subject')+'-'+crypto.randomUUID().slice(0,8)
  Object.assign(placement,{subjectId,subject:name,subjectHi:fields.subjectHi.value.trim()||name})
 }
 const selectedChapter=fields.chapter.value
 if(selectedChapter==='+'){
  const name=fields.chapterName.value.trim()
  if(!name)throw Error('Enter a chapter name.')
  const existingChapters=chapterGroups(setList().filter(set=>set.subjectId===placement.subjectId))
  placement.chapter=existingChapters.find(group=>group.key===name.toLowerCase())?.name||name
 }else if(selectedChapter){
  placement.chapter=selectedChapter==='merged'?'Merged':selectedChapter.slice('chapter:'.length)
 }
 return placement
}
async function importFiles(form){
 const files=[...form.elements.files.files],status=form.querySelector('#importStatus'),button=form.querySelector('[type="submit"]')
 const placement=importPlacement(form)
 const messages=[]
 let added=0,lastChapter
 button.disabled=true
 try{
  for(const file of files){
   try{
    if(file.size>1500000)throw Error('File too large')
    const data=JSON.parse(await file.text())
    if(!data||typeof data!=='object'||Array.isArray(data))throw Error('A set file must contain a JSON object.')
    const {set}=await api('import','POST',{...data,...placement})
    messages.push(file.name+' — added to '+set.subject+' / '+set.chapter)
    added++;lastChapter=set.chapter
   }catch(error){messages.push(file.name+' — '+error.message)}
   status.textContent=messages.join('\n')
  }
  if(added){
   catalog=await api('catalog')
   if(!form.isConnected)return
   form.elements.subject.innerHTML=importSubjectOptions(placement.subjectId||'')
   const selected=placement.chapter===undefined?'':lastChapter==='Merged'?'merged':'chapter:'+lastChapter
   updateImportSubject(form,selected)
   root.querySelector('#sidebar').outerHTML=nav()
   if(added===files.length)form.elements.files.value=''
  }
 }finally{button.disabled=false}
}
function template(){
 const e={schemaVersion:1,subjectId:'history',subject:'History',subjectHi:'इतिहास',setId:'history-01',title:'History Set 01',chapter:'Ancient History',durationMinutes:120,marking:{correct:2,incorrect:-.667,skipped:0},questions:[{id:'history-01-001',topic:'Topic name',question:{en:'Question in English',hi:'हिंदी में सवाल'},options:[{en:'Option A',hi:'विकल्प A'},{en:'Option B',hi:'विकल्प B'},{en:'Option C',hi:'विकल्प C'},{en:'Option D',hi:'विकल्प D'}],answer:0,explanation:{en:'Explanation',hi:'व्याख्या'},sourceType:'original',format:'Single choice',negative:false,reference:'https://www.indiacode.nic.in/'}]}
 download(new Blob([JSON.stringify(e,null,2)],{type:'application/json'}),'question-set-template.json');pop('Template downloaded. Add 99 more questions before import.')
}
let busy=false
document.addEventListener('click',async e=>{
 let el=e.target.closest('[data-act]');if(!el||el.disabled)return
 let act=el.dataset.act,v=el.dataset.value
 try{
  if(act==='nav'){view=v;subject='';chapter='';filter='all';search='';renderDashboard()}
  else if(act==='subject'){view='Question bank';subject=v;chapter='';filter='all';search='';renderDashboard()}
  else if(act==='menu'){document.querySelector('#sidebar')?.classList.toggle('open')}
  else if(act==='logout'){await api('logout','POST',{});me=null;catalog=null;view='Overview';login()}
  else if(act==='migrate'){await migrate()}
  else if(['start','review','retake'].includes(act)){if(busy)return;busy=true;el.disabled=true;try{await enter(act==='review'?null:v,act==='review'?v:null)}finally{busy=false;el.disabled=false}}
  else if(act==='answer'){exam.attempt.payload.answers[exam.attempt.payload.position]=+v;queueSave();renderExam()}
  else if(act==='clear'){exam.attempt.payload.answers[exam.attempt.payload.position]=null;queueSave();renderExam()}
  else if(act==='flag'){let p=exam.attempt.payload;p.flags[p.position]=!p.flags[p.position];queueSave();renderExam()}
  else if(act==='move'){changeQuestion(+v)}
  else if(act==='jump'){let p=exam.attempt.payload,ls=p.answers.map((_,i)=>i).filter(i=>v==='blank'?p.answers[i]==null:p.flags[i]);if(ls.length)changeQuestion(ls.find(i=>i>p.position)??ls[0]);else pop('No matching questions')}
  else if(act==='reviewFilter')setReviewFilter(v)
  else if(act==='askSubmit')askSubmit()
  else if(act==='closeDialog')dialog.close()
  else if(act==='submit')await submit()
  else if(act==='leave')await leave()
  else if(act==='copyResult')copyResult()
  else if(act==='template')template()
  else if(act==='download'){const data=await api('download/'+v+'.json');download(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),v+'.json')}
 }catch(err){pop(err.message)}
})
document.addEventListener('keydown',e=>{if(!exam||exam.attempt.submittedAt||dialog.open||e.ctrlKey||e.metaKey||e.altKey)return;let ix='abcd'.indexOf(e.key.toLowerCase());if(e.key.length===1&&ix>=0){exam.attempt.payload.answers[exam.attempt.payload.position]=exam.attempt.payload.order[exam.attempt.payload.position][ix];queueSave();renderExam()}})
window.addEventListener('beforeunload',()=>{if(exam&&!exam.attempt.submittedAt)cacheDraft()})
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'&&exam&&!exam.attempt.submittedAt){cacheDraft();fetchApi('attempt/'+exam.attempt.id,'PUT',statePayload(),true).catch(()=>{})}})
;(async()=>{try{me=(await api('me')).profile;await loadDashboard(true)}catch(e){login(e.status===401?'':e.message)}})()
