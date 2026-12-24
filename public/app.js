const root=document.querySelector('#root'),dialog=document.querySelector('#dialog'),dc=document.querySelector('#dialogContent')
let me=null,catalog=null,view='Overview',subject='',chapter='',filter='all',search='',exam=null,reviewFilter='all',timer=null,startAt=0,elapsedBase=0,saveTimer=null,saveQueue=Promise.resolve(),dirty=false,saveMessage='',saveVersion=0,submitting=false,toastTimer=null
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
async function api(path,method='GET',data,keepalive=false){
 let r
 try{r=await fetchApi(path,method,data,keepalive)}catch{throw Error('Could not connect. Check your connection and try again.')}
 const v=await r.json().catch(()=>null)
 if(!r.ok||!v){let er=new Error(v?.error||'The workspace did not respond. Try again.');er.status=r.status;throw er}
 return v
}
const action=(name,value='')=>'data-act="'+name+'" data-value="'+esc(value)+'"'
const button=(label,name,value,cls='')=>'<button type="button" class="btn '+cls+'" '+action(name,value)+'>'+esc(label)+'</button>'
function bilingual(x){return esc(x.en)+'<span class="bilingual" lang="hi">'+esc(x.hi)+'</span>'}
function login(error=''){
 root.innerHTML=`<main class="login">
  <section class="login-visual" aria-label="Study & Revision">
   <div class="brand"><div class="logo" aria-hidden="true">S</div><div><strong>Study & Revision</strong><small>UPSC CSE 2027</small></div></div>
   <div class="login-story"><p>Timed practice in English and हिन्दी</p><div class="display-type">Your UPSC<br>study space.</div></div>
  </section>
  <section class="login-form"><div class="login-panel">
   <div class="eyebrow">Study & Revision</div><h1 id="loginHeading">Welcome back</h1><p>Sign in to continue your practice and review your progress.</p>
   <form id="loginForm" aria-labelledby="loginHeading">
    <label for="username">Username</label><input id="username" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" required maxlength="64">
    <label for="password">Password</label><div class="password-field"><input id="password" name="password" type="password" autocomplete="current-password" required maxlength="256"><button class="password-toggle" type="button" aria-controls="password">Show</button></div>
    <p id="loginError" class="login-error" role="alert">${esc(error)}</p>
    <button type="submit" class="btn primary">Sign in</button>
   </form>
  </div></section></main>`
 const form=document.querySelector('#loginForm'),password=form.elements.password
 const toggle=form.querySelector('.password-toggle')
 toggle.addEventListener('click',()=>{
  const showing=password.type==='password'
  password.type=showing?'text':'password'
  toggle.textContent=showing?'Hide':'Show'
  toggle.setAttribute('aria-label',showing?'Hide password':'Show password')
 })
 toggle.setAttribute('aria-label','Show password')
 form.addEventListener('submit',async event=>{
  event.preventDefault()
  const btn=form.querySelector('[type="submit"]'),message=form.querySelector('#loginError')
  if(btn.disabled)return
  message.textContent='';btn.disabled=true;btn.textContent='Signing in…'
  try{
   const {profile}=await api('login','POST',{username:form.elements.username.value.trim(),password:password.value})
   me=profile
   await loadDashboard(true)
   window.scrollTo(0,0)
   document.querySelector('.head h1')?.focus({preventScroll:true})
  }catch(error){
   message.textContent=error.message
   btn.disabled=false;btn.textContent='Sign in'
  }
 })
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
 const t=totals(),progress=Math.round(100*t.mastery/Math.max(1,t.totalSets))
 return `<aside class="side" id="sidebar" aria-label="Workspace navigation">
  <div class="brand"><div class="logo" aria-hidden="true">S</div><div><strong>Study & Revision</strong><small>UPSC CSE 2027</small></div></div>
  <div><p class="nav-title">Workspace</p><nav class="nav" aria-label="Workspace">${items.map(([name,icon])=>
   `<button type="button" class="${view===name?'active':''}" ${view===name?'aria-current="page"':''} ${action('nav',name)}><span class="nav-icon" aria-hidden="true">${icon}</span>${name}</button>`
  ).join('')}</nav></div>
  <div><p class="nav-title">Subjects</p><nav class="nav" aria-label="Subjects">${subjects().map(s=>
   `<button type="button" class="${view==='Question bank'&&subject===s.subjectId?'active':''}" ${action('subject',s.subjectId)}><span class="nav-icon" aria-hidden="true">▣</span><span>${esc(s.subject)}</span></button>`
  ).join('')}</nav></div>
  <div class="side-bottom">
   <div class="side-box"><div class="row"><span>Mastery progress</span><b>${progress}%</b></div><div class="bar"><span style="width:${progress}%"></span></div><small>${t.mastery} of ${t.totalSets} sets mastered</small></div>
   <div class="profile"><div class="avatar" aria-hidden="true">${esc(me.name[0])}</div><div><b>${esc(me.name)}</b><small>${me.admin?'Administrator':'Learner'}</small></div><button type="button" class="logout" title="Sign out" ${action('logout')}>Exit</button></div>
  </div>
 </aside>`
}
function title(heading,description){
 return `<div class="head"><h1 tabindex="-1">${esc(heading)}</h1><p>${esc(description)}</p></div>`
}
function stat(icon,label,value,description){
 return `<div class="stat"><div class="row"><span class="stat-label">${esc(label)}</span><span class="stat-icon" aria-hidden="true">${icon}</span></div><strong>${esc(value)}</strong><small>${esc(description)}</small></div>`
}
function progressCard(set){
 const draft=draftFor(set.setId),first=firstFor(set.setId),best=bestFor(set.setId),mastered=best?.result.correct===set.count
 const state=mastered&&!draft?['Mastered','green']:draft?['In progress','amber']:first?['Completed','blue']:['Ready','']
 const answered=draft?draft.answered:first?set.count:0
 return `<article class="set">
  <div class="row"><div class="subject-icon" aria-hidden="true">▤</div><span class="pill ${state[1]}">${state[0]}</span></div>
  <div class="set-heading"><h3>${esc(set.title)}</h3><small>${esc(set.subject)} · ${set.count} questions · ${set.durationMinutes} min</small></div>
  <div class="bar" role="progressbar" aria-label="Questions answered" aria-valuemax="${set.count}" aria-valuenow="${answered}"><span style="width:${100*answered/set.count}%"></span></div>
  <div class="row set-meta"><small>${draft?answered+' answered':first?'First: '+fixed(first.result.marks)+'/'+first.result.total:'Not attempted'}</small>${best||set.pyq?`<small>${best?'Best '+pct(best.result.accuracy):set.pyq+' PYQs'}</small>`:''}</div>
  <div class="set-actions">${button(draft?'Resume':first?'Retake':'Start test','start',set.setId,'primary')}${first?button('Review','review',best.id,'small'):''}${me.admin?button('JSON','download',set.setId,'small'):''}</div>
 </article>`
}
function overview(){
 const t=totals(),sets=setList()
 const current=sets.find(s=>draftFor(s.setId))||sets.find(s=>!firstFor(s.setId))||sets[0]
 const submitted=catalog.progress.filter(p=>p.result).sort((a,b)=>a.submittedAt-b.submittedAt)
 const coverage=Math.round(100*t.questions/Math.max(1,t.bank))
 const chart=submitted.length?`<div class="chart">${submitted.slice(-6).map(p=>
  `<div class="chart-col"><b>${pct(p.result.accuracy)}</b><div class="chart-bar" style="--value:${Math.max(3,p.result.accuracy||0)}%"></div><div class="chart-label">${esc(p.setId.replace('polity-','Set '))}</div></div>`
 ).join('')}</div>`:'<div class="empty">Complete a test to see your accuracy trend.</div>'
 const recent=submitted.slice(-4).reverse()
 const archive=me.admin?`<div class="card"><div class="row"><h2>Earlier diagnostic</h2><span class="pill">Archived</span></div>
  <div class="tablewrap"><table><thead><tr><th>Block</th><th>Score</th><th>Accuracy</th></tr></thead><tbody>
  ${catalog.baseline.map(x=>`<tr><td>${esc(x.title)}</td><td>${fixed(x.marks)} / ${x.total}</td><td>${pct(100*x.correct/(x.correct+x.wrong))}</td></tr>`).join('')}
  <tr><td>GT-01-C</td><td>${firstFor('legacy-c')?fixed(firstFor('legacy-c').result.marks)+' / 40':'—'}</td><td>${pct(firstFor('legacy-c')?.result.accuracy)}</td></tr>
  </tbody></table></div><div class="row diagnostic-actions">${button('Open Block C','start','legacy-c','small')}${button('Recover old browser progress','migrate','','small')}</div>
 </div>`:''
 return title('Welcome, '+me.name,'Continue your UPSC practice and track what needs revision.')+`
  <section class="hero"><div>
   <p class="eyebrow">${current&&draftFor(current.setId)?'Continue your test':'Recommended next'}</p>
   <h2>${esc(current?.title||'Explore the question bank')}</h2>
   ${current?`<p class="hero-details">${esc(current.subject)} <span>·</span> ${current.count} questions <span>·</span> ${current.durationMinutes} min</p>`:''}
   <div class="hero-actions">${current?button(draftFor(current.setId)?'Resume test':'Start test','start',current.setId,'primary'):''}${button('Question bank','nav','Question bank','hero-secondary')}</div>
  </div><div class="hero-art" style="--p:${coverage}%"><div><strong>${coverage}%</strong><span>Bank covered</span></div></div></section>
  <div class="stats">
   ${stat('▤','Question bank',t.bank.toLocaleString('en-IN'),t.totalSets+' practice sets')}
   ${stat('◷','Completed',t.completed+' / '+t.totalSets,t.questions+' questions covered')}
   ${stat('◎','First-attempt accuracy',pct(t.accuracy),t.correct+' correct · '+t.wrong+' wrong')}
   ${stat('★','Mastered sets',t.mastery+' / '+t.totalSets,'Full score on a retake or first attempt')}
  </div>
  <div class="two">
   <div class="card"><div class="row"><h2>Accuracy trend</h2>${button('Performance','nav','Performance','small')}</div>${chart}</div>
   <div class="card"><div class="row"><h2>Revision targets</h2></div>
    <div class="topic"><div class="row"><b>Accuracy</b><small>${pct(t.accuracy)} / 90%</small></div><div class="bar"><span style="width:${Math.min(100,(t.accuracy||0)/.9)}%"></span></div></div>
    <div class="topic"><div class="row"><b>Net score</b><small>${pct(t.total?100*t.marks/t.total:null)} / 80%</small></div><div class="bar"><span style="width:${Math.max(0,Math.min(100,t.total?125*t.marks/t.total:0))}%"></span></div></div>
   </div>
  </div>
  <div class="row section-heading"><h2 class="section-title">Continue studying</h2>${button('View all sets','nav','Question bank','small')}</div>
  <div class="card-grid">${sets.slice(0,3).map(progressCard).join('')}</div>
  <div class="two dashboard-activity"><div class="card"><div class="row"><h2>Recent activity</h2>${button('All history','nav','Attempt history','small')}</div>
   ${recent.length?recent.map(p=>`<div class="recent-item row"><div><b>${esc(catalog.sets.find(x=>x.setId===p.setId)?.title||p.setId)}</b><div class="subtle">${date(p.submittedAt)} · ${fixed(p.result.marks)} / ${p.result.total}</div></div>${button('Review','review',p.id,'small')}</div>`).join(''):'<div class="empty">No submitted tests yet.</div>'}
  </div>${archive}</div>`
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
function topicsFrom(results){let topic=Object.create(null);for(let p of results){let r=p.result||p;for(let [k,v] of Object.entries(r.topics||{})){let x=topic[k]||={total:0,correct:0,wrong:0,skipped:0};for(let s of Object.keys(x))x[s]+=v[s]}}return Object.entries(topic).sort((a,b)=>(a[1].correct/Math.max(1,a[1].total-a[1].skipped))-(b[1].correct/Math.max(1,b[1].total-b[1].skipped)))}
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
const mobileLayout=matchMedia('(max-width: 760px)')
function setMenu(open){
 const sidebar=root.querySelector('#sidebar'),trigger=root.querySelector('.mobile-menu')
 if(!sidebar||!trigger)return
 const restoreFocus=sidebar.contains(document.activeElement)
 open=open&&mobileLayout.matches
 sidebar.classList.toggle('open',open)
 trigger.setAttribute('aria-expanded',String(open))
 root.querySelector('.menu-scrim').hidden=!open
 root.querySelector('.main').inert=open
 if(open)(sidebar.querySelector('[aria-current="page"]')||sidebar.querySelector('button')).focus()
 else if(mobileLayout.matches&&restoreFocus)trigger.focus()
}
mobileLayout.addEventListener('change',()=>setMenu(false))
function renderDashboard(){
 stopTimer();exam=null
 const body=view==='Question bank'?bankView():view==='Attempt history'?historyView():view==='Performance'?performance():view==='Import JSON'?importView():overview()
 root.innerHTML=`<div class="layout">${nav()}<button class="menu-scrim" type="button" ${action('closeMenu')} aria-label="Close navigation" hidden></button>
 <div class="main"><header class="topbar"><div class="topbar-start">
  <button type="button" class="btn mobile-menu" ${action('menu')} aria-label="Open navigation" aria-expanded="false" aria-controls="sidebar">☰</button>
  <span class="workspace-label">Workspace</span><span class="breadcrumb-separator" aria-hidden="true">/</span><span class="crumb">${esc(view)}</span>
 </div><div class="topbar-account"><span class="online"><span class="dot"></span>${browserApi?'Progress saved in this browser':'Progress synced'}</span><div class="avatar" aria-hidden="true">${esc(me.name[0])}</div><b>${esc(me.name)}</b></div></header>
 <main class="content">${body}</main></div></div>`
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
function timerTick(){
 if(!exam||exam.attempt.submittedAt)return
 const seconds=elapsed(),remaining=exam.set.durationMinutes*60-seconds,display=document.querySelector('#timer')
 if(display){display.textContent=clock(remaining);display.classList.toggle('over',remaining<0)}
 if(!document.hidden&&!submitting&&seconds%15===0)queueSave()
}
function localKey(){return 'study-draft-'+me.username+'-'+exam.attempt.id}
function statePayload(){return {...structuredClone(exam.attempt.payload),elapsed:elapsed()}}
function cacheDraft(payload=statePayload()){
 try{localStorage.setItem(localKey(),JSON.stringify({...payload,cachedAt:Date.now()}));return true}catch{return false}
}
function savedLabel(){return browserApi?'Saved in this browser':'Progress saved'}
function syncLabel(message){saveMessage=message;const label=document.querySelector('#syncLabel');if(label)label.textContent=message}
function queueSave(){
 if(!exam||exam.attempt.submittedAt||submitting)return
 saveVersion++;dirty=true;cacheDraft();syncLabel('Saving…');clearTimeout(saveTimer)
 saveTimer=setTimeout(()=>flushSave().catch(()=>{}),450)
}
function flushSave(keepalive=false){
 clearTimeout(saveTimer)
 if(!exam||exam.attempt.submittedAt||submitting)return saveQueue
 const attemptId=exam.attempt.id,payload=statePayload(),cached=cacheDraft(payload),version=++saveVersion
 dirty=false;syncLabel('Saving…')
 saveQueue=saveQueue.catch(()=>{}).then(async()=>{
  try{
   await api('attempt/'+attemptId,'PUT',payload,keepalive)
   if(exam?.attempt.id===attemptId&&version===saveVersion)syncLabel(savedLabel())
  }catch(error){
   if(exam?.attempt.id===attemptId&&version===saveVersion){
    dirty=true;syncLabel(cached?'Draft saved locally':'Could not save draft')
   }
   throw error
  }
 })
 return saveQueue
}
function recoverDraft(){
 try{
  const draft=JSON.parse(localStorage.getItem(localKey())),n=exam.set.count
  if(!draft||draft.cachedAt<=exam.attempt.updatedAt)return false
  if(!Array.isArray(draft.answers)||draft.answers.length!==n||!draft.answers.every(answer=>answer===null||(Number.isInteger(answer)&&answer>=0&&answer<4)))return false
  if(!Array.isArray(draft.flags)||draft.flags.length!==n||!draft.flags.every(flag=>typeof flag==='boolean'))return false
  if(!Number.isInteger(draft.position)||draft.position<0||draft.position>=n||!Number.isFinite(draft.elapsed)||draft.elapsed<0)return false
  const {answers,flags,position,elapsed:seconds}=draft
  exam.attempt.payload={...exam.attempt.payload,answers,flags,position,elapsed:Math.max(exam.attempt.payload.elapsed||0,seconds)}
  return true
 }catch{return false}
}
async function enter(setId,attemptId=null){
 const data=attemptId?await api('attempt/'+attemptId):await api('start','POST',{setId})
 stopTimer();dirty=false;saveMessage='';exam=data;reviewFilter='all'
 if(!exam.attempt.submittedAt){
  dirty=recoverDraft()
  elapsedBase=exam.attempt.payload.elapsed||0;startAt=Date.now();timer=setInterval(timerTick,1000)
 }else{elapsedBase=0;startAt=Date.now()}
 renderExam(true);window.scrollTo(0,0)
 if(dirty&&!exam.attempt.submittedAt)queueSave()
}
function matching(){let {attempt,set}=exam,p=attempt.payload
 return set.questions.map((_,i)=>i).filter(i=>reviewFilter==='all'||(reviewFilter==='missed'?attempt.result.status[i]!=='correct':reviewFilter==='flagged'?p.flags[i]:reviewFilter==='blank'?p.answers[i]==null:reviewFilter==='pyq'?['pyq','user-provided-pyq'].includes(set.questions[i].sourceType):reviewFilter.startsWith('topic:')?set.questions[i].topic===reviewFilter.slice(6):true))
}
function questionNumber(q,i){return q.number||i+1}
function renderExam(focusQuestion=false){
 if(!exam)return
 const {set,attempt}=exam,review=!!attempt.submittedAt
 const {payload:p,result:r}=attempt,idx=p.position,q=set.questions[idx],n=set.count,a=p.answers[idx]
 const done=p.answers.filter(v=>v!=null).length,flagged=p.flags.filter(Boolean).length
 const shown=matching(),pos=shown.indexOf(idx)
 const previousFocus=root.contains(document.activeElement)?document.activeElement:undefined
 const focusAction=previousFocus?.dataset.act,focusValue=previousFocus?.dataset.value
 const questionLabel=q.sourceType==='pyq'?'UPSC PYQ '+q.year:q.sourceType==='user-provided-pyq'?'Imported PYQ':q.sourceType==='user-provided'?'Imported question':'Original'
 const verdict=review?r.status[idx]:null
 const answerButtons=p.order[idx].map((choice,letter)=>{
  const correct=review&&q.answer===choice,selected=a===choice
  const state=correct?'right':selected?(review?'wrong':'selected'):''
  return `<button type="button" ${review?'disabled':action('answer',choice)} class="option ${state}" ${review?'':`aria-pressed="${selected}"`}>
   <span class="letter">${'ABCD'[letter]}</span><span class="option-copy">${bilingual(q.options[choice])}${review&&(correct||selected)?`<span class="answer-note">${[correct?'Correct answer':'',selected?'Your answer':''].filter(Boolean).join(' · ')}</span>`:''}</span>
  </button>`
 }).join('')
 const explanation=review?`<div class="explanation"><h3>Explanation</h3>${bilingual(q.explanation)}
  ${q.reference&&/^https:\/\//.test(q.reference)?`<a href="${esc(q.reference)}" target="_blank" rel="noopener">Source reference ↗</a>`:''}</div>`:''
 const result=review?`<section class="card review-banner"><div class="row">
   <div><div class="eyebrow">Submitted score</div><strong>${fixed(r.marks)} / ${r.total}</strong></div>
   <div><b>${r.correct} correct · ${r.wrong} wrong · ${r.skipped} skipped</b><div class="subtle">Accuracy ${pct(r.accuracy)} · Net ${pct(100*r.marks/r.total)}</div></div>
   ${button('Retake test','retake',set.setId,'primary')}
  </div><details><summary>Topic-wise result</summary>${topicRows([r])}</details></section>`:''
 const filterButton=(label,key)=>`<button type="button" class="btn small ${reviewFilter===key?'active':''}" aria-pressed="${reviewFilter===key}" ${action('reviewFilter',key)}>${label}</button>`
 const next=pos+1<shown.length?button(review||a!=null?'Next question':'Skip question','move',shown[pos+1],'primary'):
  review?button('All questions','reviewFilter','all','primary'):button('Finish test','askSubmit','','primary')
 root.innerHTML=`<header class="exam-head">
  <div class="exam-header-title">${button('← Dashboard','leave','','small')}<div><h1>${esc(set.title)}</h1><div class="subtle">${esc(set.subject)} · ${review?'Answer review':done+' / '+n+' answered'}</div></div></div>
  <div class="exam-tools">${review?'<span class="pill green">Submitted</span>':`<span class="online save-label" id="syncLabel" role="status">${saveMessage||(dirty?'Saving…':savedLabel())}</span><span id="timer" class="timer ${elapsed()>set.durationMinutes*60?'over':''}" aria-label="Time remaining">${clock(set.durationMinutes*60-elapsed())}</span>${button('Submit test','askSubmit','','primary')}`}
   ${button('Question list','navigator','','small navigator-link')}</div>
 </header><main class="exam-main">${result}<div class="exam-layout">
  <article class="question">
   <div class="row question-top"><div class="tag">Question ${questionNumber(q,idx)} <span>· ${esc(questionLabel)}</span></div>
    ${review?`<span class="pill ${verdict==='correct'?'green':verdict==='wrong'?'red':''}">${verdict==='correct'?'Correct · +2':verdict==='wrong'?'Incorrect · −0.667':'Skipped · 0'}</span>`:
     button(p.flags[idx]?'★ Flagged':'☆ Flag for review','flag','',p.flags[idx]?'flag-on small':'small')}
   </div>
   <h2 id="questionTitle" tabindex="-1">${bilingual(q.question)}</h2>
   ${review&&q.topic?`<p class="question-topic">${esc(q.topic)}</p>`:''}
   <div class="options">${answerButtons}</div>${explanation}
   <footer class="question-controls"><button type="button" class="btn" ${action('move',shown[pos-1])} ${pos<=0?'disabled':''}>Previous</button>
    ${review?'':`<button type="button" class="btn quiet small" ${action('clear')} ${a==null?'disabled':''}>Clear</button>`}${next}
   </footer>
  </article>
  <aside class="card navigator" id="navigator" aria-labelledby="navigatorTitle">
   <div class="row"><h3 id="navigatorTitle" tabindex="-1">${review?'Review navigator':'Question navigator'}</h3><span class="pill">${review?shown.length+' shown':done+'/'+n}</span></div>
   <div class="bar"><span style="width:${100*(review?r.correct:done)/n}%"></span></div>
   <div class="filter">${review?filterButton('All','all')+filterButton('Wrong & skipped','missed')+filterButton('Flagged','flagged')+filterButton('PYQs','pyq'):
    button('Blank '+(n-done),'jump','blank','small')+button('Flagged '+flagged,'jump','flagged','small')}</div>
   <div class="palette">${shown.map(i=>`<button type="button" class="qnav ${review?r.status[i]:p.answers[i]!=null?'answered':''}${idx===i?' current':''}${p.flags[i]?' flagged':''}" ${action('move',i)} ${idx===i?'aria-current="true"':''} aria-label="Question ${questionNumber(set.questions[i],i)}">${questionNumber(set.questions[i],i)}</button>`).join('')}</div>
   <div class="legend"><span><i class="green"></i> ${review?'Correct':'Answered'}</span>
    ${review?'<span><i class="red"></i> Incorrect</span>':''}<span><i class="gold"></i> Flagged</span><span><i></i> ${review?'Skipped':'Unanswered'}</span></div>
   ${review?`<div class="line-sep"></div>${button('Export result summary','copyResult','','small')}`:'<p class="subtle navigator-note">+2 correct · −0.667 wrong · 0 skipped. You can continue in overtime.</p>'}
  </aside>
 </div></main>`
 const match=focusAction?all(root,'[data-act]').find(el=>el.dataset.act===focusAction&&el.dataset.value===focusValue&&!el.disabled):null
 if(focusQuestion||(!match&&focusAction))root.querySelector('#questionTitle').focus({preventScroll:true})
 else match?.focus({preventScroll:true})
}
function changeQuestion(i){
 if(!exam||!Number.isInteger(i)||i<0||i>=exam.set.count)return
 exam.attempt.payload.position=i
 if(!exam.attempt.submittedAt)queueSave()
 renderExam(true);window.scrollTo(0,0)
}
function setReviewFilter(value){
 const previous=reviewFilter
 reviewFilter=value
 const shown=matching()
 if(!shown.length){reviewFilter=previous;pop('No questions in this filter');return}
 changeQuestion(shown[0])
}
function askSubmit(){
 if(submitting||dialog.open||!exam||exam.attempt.submittedAt)return
 const {answers,flags}=exam.attempt.payload,done=answers.filter(v=>v!=null).length
 dc.innerHTML=`<h2 id="dialogTitle">Submit this test?</h2><p>${done} answered · ${answers.length-done} skipped · ${flags.filter(Boolean).length} flagged</p>
  <p class="subtle">Your score and explanations will be available after submission.</p><div class="row">
  ${button('Keep working','closeDialog','','quiet')}${button('Confirm submission','submit','','primary')}</div>`
 dialog.showModal()
}
dialog.addEventListener('cancel',event=>{if(submitting)event.preventDefault()})
async function submit(){
 if(submitting||!exam||exam.attempt.submittedAt)return
 const btn=dc.querySelector('[data-act="submit"]'),cancel=dc.querySelector('[data-act="closeDialog"]')
 submitting=true;btn.disabled=cancel.disabled=true;btn.textContent='Submitting…'
 clearTimeout(saveTimer)
 const attemptId=exam.attempt.id
 try{
  await saveQueue.catch(()=>{})
  let data
  try{data=await api('attempt/'+attemptId,'PUT',{...statePayload(),submit:true})}
  catch(error){
   if(error.status!==409)throw error
   data=await api('attempt/'+attemptId)
   if(!data.attempt.submittedAt)throw error
  }
  try{localStorage.removeItem(localKey())}catch{}
  exam=data;exam.attempt.payload.position=0;dirty=false;saveMessage=''
  stopTimer();reviewFilter='all';dialog.close();renderExam(true);window.scrollTo(0,0)
  pop('Test submitted. Your score is saved.')
 }catch(error){pop(error.message)}
 finally{submitting=false;btn.disabled=cancel.disabled=false;btn.textContent='Confirm submission'}
}
async function leave(){
 let message=''
 if(exam&&!exam.attempt.submittedAt){
  try{await flushSave()}catch{
   if(!cacheDraft()){pop('Your draft could not be saved. Try again before leaving.');return}
   message='Draft saved locally. It will be recovered when you resume.'
  }
 }
 stopTimer();exam=null;dirty=false;saveMessage=''
 try{await loadDashboard()}catch(error){renderDashboard();message=message||error.message}
 window.scrollTo(0,0)
 root.querySelector('.head h1')?.focus({preventScroll:true})
 if(message)pop(message)
}
async function copyResult(){
 const {attempt,set}=exam,r=attempt.result
 const lines=set.questions.map((q,i)=>q.id+' '+r.status[i]+' · '+q.topic+' · selected '+(attempt.payload.answers[i]==null?'skip':attempt.payload.answers[i]+1)+' / correct '+(q.answer+1))
 const summary=set.title+' | '+r.correct+' correct, '+r.wrong+' wrong, '+r.skipped+' skipped | '+fixed(r.marks)+'/'+r.total+' | '+pct(r.accuracy)
 const text=[summary,...lines].join('\n')
 try{await navigator.clipboard.writeText(text);pop('Result summary copied')}
 catch{download(new Blob([text],{type:'text/plain'}),'result-'+set.setId+'.txt')}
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
 if(button.disabled||!files.length)return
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
   setMenu(false);root.querySelector('#sidebar').outerHTML=nav()
   if(added===files.length)form.elements.files.value=''
  }
 }finally{button.disabled=false}
}
function template(){
 const e={schemaVersion:1,subjectId:'history',subject:'History',subjectHi:'इतिहास',setId:'history-01',title:'History Set 01',chapter:'Ancient History',durationMinutes:120,marking:{correct:2,incorrect:-.667,skipped:0},questions:[{id:'history-01-001',topic:'Topic name',question:{en:'Question in English',hi:'हिंदी में सवाल'},options:[{en:'Option A',hi:'विकल्प A'},{en:'Option B',hi:'विकल्प B'},{en:'Option C',hi:'विकल्प C'},{en:'Option D',hi:'विकल्प D'}],answer:0,explanation:{en:'Explanation',hi:'व्याख्या'},sourceType:'original',format:'Single choice',negative:false,reference:'https://www.indiacode.nic.in/'}]}
 download(new Blob([JSON.stringify(e,null,2)],{type:'application/json'}),'question-set-template.json');pop('Template downloaded. Add 99 more questions before import.')
}
let busy=false
async function transition(element,task){
 if(busy)return
 busy=true;element.disabled=true
 try{await task()}
 finally{busy=false;element.disabled=false}
}
function openView(next,nextSubject=''){
 view=next;subject=nextSubject;chapter='';filter='all';search=''
 renderDashboard();window.scrollTo(0,0)
 root.querySelector('.head h1')?.focus({preventScroll:true})
}
document.addEventListener('click',async e=>{
 let el=e.target.closest('[data-act]');if(!el||el.disabled)return
 let act=el.dataset.act,v=el.dataset.value
 if(busy&&['nav','subject','answer','flag','clear','move','askSubmit'].includes(act))return
 try{
  if(act==='nav')openView(v)
  else if(act==='subject')openView('Question bank',v)
  else if(act==='menu')setMenu(el.getAttribute('aria-expanded')!=='true')
  else if(act==='closeMenu')setMenu(false)
  else if(act==='logout')await transition(el,async()=>{await api('logout','POST',{});me=null;catalog=null;view='Overview';login();window.scrollTo(0,0);root.querySelector('#username').focus()})
  else if(act==='migrate'){await migrate()}
  else if(['start','review','retake'].includes(act))await transition(el,()=>enter(act==='review'?null:v,act==='review'?v:null))
  else if(act==='answer'){exam.attempt.payload.answers[exam.attempt.payload.position]=+v;queueSave();renderExam()}
  else if(act==='clear'){exam.attempt.payload.answers[exam.attempt.payload.position]=null;queueSave();renderExam()}
  else if(act==='flag'){let p=exam.attempt.payload;p.flags[p.position]=!p.flags[p.position];queueSave();renderExam()}
  else if(act==='move'){changeQuestion(+v)}
  else if(act==='jump'){let p=exam.attempt.payload,ls=p.answers.map((_,i)=>i).filter(i=>v==='blank'?p.answers[i]==null:p.flags[i]);if(ls.length)changeQuestion(ls.find(i=>i>p.position)??ls[0]);else pop('No matching questions')}
  else if(act==='reviewFilter')setReviewFilter(v)
  else if(act==='askSubmit')askSubmit()
  else if(act==='closeDialog')dialog.close()
  else if(act==='submit')await submit()
  else if(act==='leave')await transition(el,leave)
  else if(act==='navigator'){const heading=root.querySelector('#navigatorTitle');heading.scrollIntoView();heading.focus({preventScroll:true})}
  else if(act==='copyResult')await copyResult()
  else if(act==='template')template()
  else if(act==='download'){const data=await api('download/'+v+'.json');download(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),v+'.json')}
 }catch(err){pop(err.message)}
})
document.addEventListener('keydown',event=>{
 if(event.key==='Escape'&&root.querySelector('#sidebar.open')){setMenu(false);return}
 if(!exam||exam.attempt.submittedAt||dialog.open||busy||event.repeat||event.ctrlKey||event.metaKey||event.altKey||event.target.closest?.('input,textarea,select,[contenteditable]'))return
 const letter='abcd'.indexOf(event.key.toLowerCase())
 if(event.key.length===1&&letter>=0){
  const p=exam.attempt.payload;p.answers[p.position]=p.order[p.position][letter]
  queueSave();renderExam()
 }
})
window.addEventListener('pagehide',()=>{if(exam&&!exam.attempt.submittedAt)cacheDraft()})
document.addEventListener('visibilitychange',()=>{
 if(document.visibilityState==='hidden'&&exam&&!exam.attempt.submittedAt){cacheDraft();flushSave(true).catch(()=>{})}
})
;(async()=>{try{me=(await api('me')).profile;await loadDashboard(true)}catch(e){login(e.status===401?'':e.message)}})()
