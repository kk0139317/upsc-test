const key='polityFT01v1',ids=bank.map((_,i)=>i),L='ABCD',marks=(c,w)=>((2000*c-667*w)/1000).toFixed(3),app=document.getElementById('app')
const bi=x=>x.split('~').map((s,j)=>j?'<i lang="hi">'+s+'</i>':s).join('')
let warning='',filter='All',prev=null
function read(k){try{return JSON.parse(localStorage.getItem(k))}catch{return null}}
let block=read('kundanGT01Cv1')?.h?.[0]
if(block&&Array.isArray(block.a)){
let keys=[1,3,0,2,1,1,2,1,0,2,3,0,2,1,3,2,0,1,3,2]
let c=keys.filter((v,i)=>block.a[i]===v).length,w=block.a.filter(v=>v!=null).length-c
prev={c,w,m:marks(c,w)}
}
function mix(old){let a=[0,1,2,3];do{for(let j=3;j>0;j--){let k=Math.floor(Math.random()*(j+1));[a[j],a[k]]=[a[k],a[j]]}}while(old&&a.some((v,j)=>old[j]===v));return a}
function fresh(old){return {a:Array(100).fill(null),f:[],p:0,h:old?.h||[],o:ids.map(i=>mix(old?.o[i])),done:false}}
let s=read(key)||fresh()
function save(){try{localStorage.setItem(key,JSON.stringify(s))}catch{warning='Browser storage unavailable. Keep the tab open.'}}
function status(r,i){return r.a[i]==null?'skip':r.a[i]===bank[i].a?'ok':'bad'}
function stats(r,ls=ids){let c=ls.filter(i=>status(r,i)=='ok').length,w=ls.filter(i=>status(r,i)=='bad').length,n=ls.length-c-w;return {c,w,n,m:marks(c,w),acc:c+w?(100*c/(c+w)).toFixed(1)+'%':'—'}}
function pick(v){if(!s.done){s.a[s.p]=v;render()}}
function move(i){if(i===undefined)return;s.p=i;render();window.scrollTo(0,0)}
function flag(){s.f[s.p]=!s.f[s.p];render()}
function jump(mode){let ls=matching(mode);if(!ls.length)return;filter=s.done?mode:'All';move(ls.find(j=>j>s.p&&!s.done)??ls[0])}
function matching(mode){return ids.filter(j=>mode=='All'||(mode=='Flagged'?s.f[j]:mode=='Blank'?s.a[j]==null:mode=='Missed'?status(s,j)!='ok':mode=='PYQ'?bank[j].py:bank[j].t==mode))}
function submitTest(){let z=stats(s);counts.textContent=(100-z.n)+' answered · '+z.n+' blank · '+s.f.filter(Boolean).length+' flagged';confirmBox.showModal()}
function finish(){if(s.done)return;confirmBox.close();s.done=true;s.h.push({a:s.a.slice(),o:s.o,f:s.f.slice()});filter='All';move(0)}
function retry(){if(!s.done)return;s=fresh(s);filter='All';move(0)}
function letter(r,i,v){return L[r.o[i].indexOf(v)]||'—'}
function report(r){let z=stats(r);return 'Polity FT01 Q61–160 | '+z.c+' right, '+z.w+' wrong, '+z.n+' skipped | '+z.m+'/200 | '+z.acc+'\n'+ids.map(i=>'Q'+bank[i].n+' '+letter(r,i,r.a[i])+' → '+letter(r,i,bank[i].a)+' '+status(r,i)+' '+bank[i].t+' · '+bank[i].k+(bank[i].neg?' negative':'')+(bank[i].py?' PYQ':'')+(r.f[i]?' flagged':'')).join('\n')}
function split(title,ls,topic=false){let z=stats(s,ls);return '<div class="line item">'+(topic?'<button onclick="jump(\''+title+'\')">'+title+'</button>':title)+' <small>'+z.c+' right · '+z.w+' wrong · '+z.n+' skipped · '+z.acc+'</small></div>'}
function analysis(){return '<details><summary>Topic & question format breakdown</summary><p class=sub>Accuracy uses attempted questions. Select a topic to review it.</p>'+[...new Set(bank.map(x=>x.t))].map(t=>split(t,matching(t),true)).join('')+'<h3>Question formats</h3>'+[...new Set(bank.map(x=>x.k))].map(k=>split(k,ids.filter(i=>bank[i].k===k))).join('')+split('Negative demand',ids.filter(i=>bank[i].neg))+split('Positive demand',ids.filter(i=>!bank[i].neg))+split('UPSC 2020',matching('PYQ'))+split('Originals',ids.filter(i=>!bank[i].py))+'</details><details><summary>Attempt history · copy results for analysis</summary>'+s.h.map((r,j)=>'<p>'+(j?'Retake '+j:'First attempt')+'</p><textarea readonly onclick="this.select()">'+report(r)+'</textarea>').join('')+'</details>'}
function render(){
save()
let i=s.p,q=bank[i],z=stats(s),d=s.done,first=s.h.length?stats(s.h[0]):null,ls=matching(filter),k=ls.indexOf(i),a=s.a[i],f=s.f[i]
let totalC=19+(prev?.c||0)+(first?.c||0),totalW=19+(prev?.w||0)+(first?.w||0)
const info='<details><summary>Programme · '+(60+(first?100:0))+' / 2,000 completed</summary>GT-01-A &nbsp;10.663 / 40 · GT-01-B &nbsp;14.664 / 40<br>GT-01-C &nbsp;'+(prev?prev.m+' / 40':'Completed · first score unavailable in this browser')+'<br>Full Test 01 &nbsp;'+(first?first.m+' / 200':'In progress')+'<br><b>Recorded first attempts &nbsp; '+marks(totalC,totalW)+' / '+(80+(prev?40:0)+(first?200:0))+'</b></details>'
const tab=m=>'<button '+(!matching(m).length?'disabled':'')+' class="'+(m===filter?'dark':'')+'" onclick="jump(\''+m+'\')">'+m+'</button>'
app.innerHTML='<div class=line><div><div class=tag>INDIAN POLITY &nbsp; / &nbsp; Q61–160</div><h1>'+(d?(z.c===100?'100/100 · Set cleared':'Answer review'):'Full Test 01')+'</h1></div><b>'+(s.h.length-Number(d)?'Retake '+(s.h.length-Number(d)):'First attempt')+' · '+(d?z.m+' / 200':100-z.n+' / 100 answered')+'</b></div>'+warning+
(d?'<div class=box><div class=stats>'+[['Correct',z.c],['Wrong',z.w],['Skipped',z.n],['Accuracy',z.acc],['Net %',(z.m/2).toFixed(2)+'%'],['First score',first.m]].map(([t,v])=>'<div><small>'+t+'</small><b>'+v+'</b></div>').join('')+'</div><div class=line><span>+'+2*z.c+' &nbsp; −'+(z.w*.667).toFixed(3)+' &nbsp; · &nbsp; '+(100-z.n)+'% attempted</span><button class=go onclick="retry()">Retake all · Shuffle options</button></div></div>'+analysis():'<progress max=100 value='+(100-z.n)+'></progress><p class=sub>+2 correct &nbsp; · &nbsp; −0.667 wrong &nbsp; · &nbsp; 0 skipped &nbsp; · &nbsp; '+(warning?'Keep this tab open':'Autosaved in this browser')+'</p>')+
'<section><article><div class=line><b>Q'+q.n+' &nbsp; <small>'+(q.py?'UPSC Prelims 2020 · GS I':'Original')+'</small></b>'+(d?'<small>'+q.t+'</small>':'<button class="'+(f?'flag':'')+'" onclick="flag()">'+(f?'★ Flagged':'☆ Flag for review')+'</button>')+'</div>'+
q.q.split('^').map((x,j)=>j?'<p>'+bi(x)+'</p>':'<h2>'+bi(x)+'</h2>').join('')+
s.o[i].map((v,j)=>'<button class="opt '+(d?(q.a==v?'ok':a===v?'bad':''):a===v?'sel':'')+'" aria-pressed="'+(a===v)+'" '+(d?'aria-disabled=true':'onclick="pick('+v+')"')+'><b>'+L[j]+'</b><div>'+bi(q.o[v])+(d?(v===q.a?' ✓ Correct':'')+(a===v?' · Your answer':''):'')+'</div></button>').join('')+
(d?'<div class=note><b>'+({ok:'Correct · +2',bad:'Incorrect · −0.667',skip:'Skipped · 0'})[status(s,i)]+'</b><p>'+bi(q.e)+'</p></div>':'')+
'<footer><button '+(k?'':'disabled')+' onclick="move('+ls[k-1]+')">← Back</button>'+(d?'':'<button onclick="pick(null)">Clear</button>')+(k+1<ls.length?'<button class=go onclick="move('+ls[k+1]+')">'+(!d&&a==null?'Skip':'Next')+' →</button>':d?'<button onclick="jump(\'All\')">All questions</button>':'<button class=go onclick="submitTest()">Finish</button>')+'</footer></article><aside><div class=line><b>'+(d?filter+' · '+ls.length:'Question map')+'</b>'+(d?'':'<button class=go onclick="submitTest()">Submit test</button>')+'</div><p class=line>'+(d?['All','Missed','Flagged','PYQ'].map(tab).join(''):'<button onclick="jump(\'Blank\')">Blank · '+z.n+'</button><button onclick="jump(\'Flagged\')">★ Flagged · '+s.f.filter(Boolean).length+'</button>')+'</p><div class=grid>'+ls.map(j=>'<button class="'+(d?status(s,j):s.a[j]!=null?'sel':'')+(j==i?' here':'')+(s.f[j]?' mark':'')+'" onclick="move('+j+')">'+(j+61)+'</button>').join('')+'</div><small>Q61–160 · '+(d?'Green correct, red wrong, white skipped':'Green answered, gold dot flagged')+'</small></aside></section>'+info+'<p class=sub>Retakes stay separate. Use the same browser profile to resume. English PYQs have study translations and shuffled options.</p>'+
(d?'<details><summary>References for review</summary><a href="https://www.legislative.gov.in/static/uploads/2025/07/ca7ce5c746fa7480804bbdeb6cb704f0.pdf">Constitution</a> · <a href="https://www.indiacode.nic.in/bitstream/123456789/15380/1/the_citizenship_act%2C_1955.pdf">Citizenship Act</a> · <a href="https://sansad.in/ls/about/constituent-assembly">Constituent Assembly</a> · <a href="https://testbook.com/ias-preparation/polity-pyq-upsc-prelims">2020 questions</a></details>':'')
}
render()
