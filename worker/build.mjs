import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
const read=p=>fs.readFileSync(p,'utf8')
const root=process.cwd()
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(p,e.name)):[path.join(p,e.name)])
const bi=x=>{const en=[],hi=[];for(let s of x.split('^')){let t=s.includes('~')?s.split('~'):s.split(' / ');en.push(t[0]);hi.push(t.slice(1).join(' / ')||t[0])}return {en:en.join('\n'),hi:hi.join('\n')}}
const BANK={}
for(const f of walk('question-bank').filter(f=>f.endsWith('.json')&&!f.endsWith('manifest.json'))){
 const d=JSON.parse(read(f))
 if(d.schemaVersion!==1||BANK[d.setId]||d.questions.length!==100)throw Error('Invalid or duplicate set '+f)
 BANK[d.setId]=d
}
const legacy=vm.runInNewContext(read('bank-src/previous-c.js')+';bank')
BANK['legacy-c']={schemaVersion:1,subjectId:'polity',subject:'Indian Polity',subjectHi:'भारतीय राजव्यवस्था',setId:'legacy-c',title:'GT-01-C (archived)',durationMinutes:24,marking:{correct:2,incorrect:-.667,skipped:0},questions:legacy.map((r,i)=>({id:'legacy-c-'+(i+1),number:41+i,topic:r[0],chapter:r[0],question:bi(r[1]),options:r.slice(2,6).map(bi),answer:Number(r[6]),explanation:bi(r[7]),format:'Mixed',negative:false,sourceType:[5,15].includes(i)?'pyq':'original',year:[5,15].includes(i)?2021:null,reference:'https://www.legislative.gov.in/'}))}
const assets={'/':{type:'text/html; charset=UTF-8',body:read('ui/index.html')},'/app.css':{type:'text/css; charset=UTF-8',body:read('ui/app.css')},'/app.js':{type:'text/javascript; charset=UTF-8',body:read('ui/app.js')}}
fs.mkdirSync('dist/server',{recursive:true});fs.mkdirSync('public',{recursive:true})
for(const f of ['index.html','app.css','app.js'])fs.copyFileSync('ui/'+f,'public/'+f)
fs.writeFileSync('dist/server/index.js','const BANK='+JSON.stringify(BANK)+';\nconst ASSETS='+JSON.stringify(assets)+';\nconst ACCOUNTS=Object.fromEntries(await Promise.all([["kundan","Kundan","KUNDAN_PASS"],["ananya","Ananya","ANANYA_PASS"]].map(async ([u,name,k])=>{const password=process.env[k];if(!password)throw Error("Missing "+k);const salt="study-v1-"+u;return [u,{name,salt,hash:await hashPassword(password,salt)}]})));\n'+read('worker/index.js').replace('const enc=new TextEncoder()',''))
// hashPassword is hoisted, but its encoder must exist before account initialization.
const target='dist/server/index.js';const lines=read(target).split('\n');const accounts=lines.splice(2,1)[0];fs.writeFileSync(target,'const enc=new TextEncoder();\n'+lines.join('\n')+'\n'+accounts+'\n')
console.log('Built',Object.keys(BANK).length-1,'100-question sets + archive')
