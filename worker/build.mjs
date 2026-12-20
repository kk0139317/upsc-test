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
const bankSource='const BANK='+JSON.stringify(BANK)+';\n'
const router=read('worker/index.js')
fs.writeFileSync('dist/server/index.js',bankSource+'const ASSETS='+JSON.stringify(assets)+';\n'+router)

const browserDir='public/study-browser'
fs.mkdirSync(browserDir,{recursive:true})
fs.writeFileSync(path.join(browserDir,'router.js'),bankSource+'const ASSETS={};\n'+router)
const schema=read('drizzle/0000_study.sql')
fs.writeFileSync(path.join(browserDir,'schema.js'),'export default '+JSON.stringify(schema)+';\n')
fs.copyFileSync('worker/browser.js',path.join(browserDir,'api.js'))
const sqliteDir='node_modules/sql.js/dist'
const sqliteSource=read(path.join(sqliteDir,'sql-wasm-browser.js'))
// The browser bundle assigns to `module` when it initializes.
fs.writeFileSync(path.join(browserDir,'sqlite.js'),'let module;\n'+sqliteSource+'\nexport default initSqlJs;\n')
fs.copyFileSync(path.join(sqliteDir,'sql-wasm-browser.wasm'),path.join(browserDir,'sqlite.wasm'))
fs.copyFileSync('node_modules/sql.js/LICENSE',path.join(browserDir,'sqlite-license.txt'))
console.log('Built',Object.keys(BANK).length-1,'100-question sets + archive')
