import {z} from 'zod'
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {createHash,randomUUID} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {spawnSync} from 'node:child_process'
export const root=fileURLToPath(new URL('../',import.meta.url))
export const home=path.resolve(process.env.NODE_TEST_CONTEXT&&process.env.ROOHFRAME_TEST||path.join(root,'.flow-local'))
const mediaBase=process.env.NODE_TEST_CONTEXT&&process.env.ROOHFRAME_TEST||root
export const input=path.join(mediaBase,'Input'),output=path.join(mediaBase,'Output')
for(const p of [input,output,home]){fs.mkdirSync(p,{recursive:true,mode:0o700});if(fs.lstatSync(p).isSymbolicLink())throw Error('Use a local folder, not a link: '+p)}
export const account=z.enum(['pro1','pro2'])
export const profile=a=>path.join(home,'profiles',account.parse(a))
export const browserPath=()=>[process.env.ROOHFRAME_CHROME,...['PROGRAMFILES','PROGRAMFILES(X86)','LOCALAPPDATA'].map(k=>path.join(process.env[k]||'C:\\Program Files','Google','Chrome','Application','chrome.exe')),'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(x=>x&&fs.existsSync(x))
export const url='https://flow.google.com/'
export function need(test,message){if(!test)throw Error(message)}
export const scene=z.object({
 prompt:z.string().trim().min(2).max(3500),
 continuePrevious:z.boolean().optional(),
 mode:z.enum(['text','ingredients','frames']).default('text'),
 images:z.array(z.string().min(1).max(240)).max(3).default([]),
 model:z.enum(['Veo 3.1 Lite','Veo 3.1 Fast','Veo 3.1 Quality']).default('Veo 3.1 Lite'),
 aspect:z.enum(['9:16','16:9']).default('9:16'),seconds:z.union([z.literal(4),z.literal(6),z.literal(8)]).default(8)
}).strict()
export const plan=z.object({account,maxPerShot:z.number().int().min(0).max(10000).optional(),deferPending:z.boolean().optional(),shots:z.array(scene).min(1).max(100),maxCredits:z.number().int().min(0).max(10000),key:z.string().regex(/^[a-zA-Z0-9_-]{3,80}$/)}).strict()
export const digest=b=>createHash('sha256').update(b).digest('hex')
export function readImage(name){
 need(/^[^\\/:*?"<>|\x00-\x1f]+\.(png|webp|jpe?g)$/i.test(name),'Use a plain JPG, PNG or WebP filename inside Input')
 const file=path.join(input,name);need(fs.existsSync(file),'Missing file in Input: '+name);const s=fs.lstatSync(file)
 need(s.isFile()&&!s.isSymbolicLink()&&s.size>8&&s.size<=20*1024*1024&&path.dirname(fs.realpathSync(file))===fs.realpathSync(input),'Only a regular image up to 20 MiB in Input is allowed')
 const buffer=fs.readFileSync(file),mimeType=buffer.subarray(0,8).toString('hex')==='89504e470d0a1a0a'?'image/png':buffer.subarray(0,3).toString('hex')==='ffd8ff'?'image/jpeg':buffer.toString('ascii',0,4)==='RIFF'&&buffer.toString('ascii',8,12)==='WEBP'?'image/webp':null
 need(mimeType,'Unrecognized image format')
 return {name,buffer,mimeType,hash:digest(buffer)}
}
export function validate(spec){
 const p=plan.parse(spec)
 for(const [index,s] of p.shots.entries()){
  if(s.continuePrevious){
   need(index>0&&s.mode==='frames'&&!s.images.length,'Linked shots need frames mode, a preceding shot and no manual references')
   need(!p.deferPending&&s.aspect===p.shots[index-1].aspect,'Linked shots must run in order with matching aspect ratios')
   s.hashes=[]
   continue
  }
  need(!(s.model==='Veo 3.1 Lite'&&s.mode==='ingredients'&&s.seconds!==8),'Veo 3.1 Lite ingredients require an 8-second shot')
  need(s.mode==='text'?s.images.length===0:s.images.length>0&&(s.mode!=='frames'||s.images.length<=2),'text uses zero images, frames uses start and optional end, ingredients uses 1–3')
  s.hashes=s.images.map(n=>readImage(n).hash)
 }
 return p
}
export function summary(p){return {account:p.account,maxPerShot:p.maxPerShot,deferPending:p.deferPending,clips:p.shots.length,seconds:p.shots.reduce((n,s)=>n+s.seconds,0),maxCredits:p.maxCredits,linkedUploads:p.shots.flatMap((s,i)=>s.continuePrevious?[{fromShot:i,toShot:i+1}]:[]),uploads:p.shots.flatMap(s=>s.images),key:p.key}}
export function probe(file){
 const pr=spawnSync('ffprobe',['-v','error','-protocol_whitelist','file','-f','mov','-select_streams','v:0','-show_entries','stream=width,height,codec_name:format=duration,format_name','-of','json',file],{encoding:'utf8',timeout:15000,windowsHide:true})
 need(pr.status===0,'ffprobe could not verify the video')
 const {streams:[v],format}=JSON.parse(pr.stdout)
 need(v?.width&&v?.height&&Number(format.duration)>0&&format.format_name.includes('mp4'),'Not an MP4 video')
 return {...v,seconds:Number(format.duration),bytes:fs.statSync(file).size}
}
export class Store{
 constructor(base=home){
  this.policy=path.join(base,'limits.json')
  this.db=new DatabaseSync(path.join(base,'jobs.sqlite'))
  this.db.exec('PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS reservations (account TEXT, day TEXT, job TEXT, shot INTEGER, cost INTEGER, PRIMARY KEY(job,shot))')
  this.db.exec('PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS batch (id TEXT PRIMARY KEY,k TEXT UNIQUE,spec TEXT,data TEXT); CREATE TABLE IF NOT EXISTS busy (account TEXT PRIMARY KEY,pid INTEGER,id TEXT)')
 }
 tx(fn){this.db.exec('BEGIN IMMEDIATE');try{const x=fn();this.db.exec('COMMIT');return x}catch(e){this.db.exec('ROLLBACK');throw e}}
 get(id){const row=this.db.prepare('SELECT data FROM batch WHERE id=?').get(id);need(row,'Unknown batch');return JSON.parse(row.data)}
 save(j){this.db.prepare('UPDATE batch SET data=? WHERE id=?').run(JSON.stringify(j),j.id)}
 daily(a,day=new Date().toISOString().slice(0,10)){
  const limit=z.number().int().min(0).max(100000).optional()
  const cfg=fs.existsSync(this.policy)?z.object({pro1:limit,pro2:limit}).strict().parse(JSON.parse(fs.readFileSync(this.policy,'utf8').replace(/^\uFEFF/,''))):{}
  const used=this.db.prepare('SELECT COALESCE(SUM(cost),0) used FROM reservations WHERE account=? AND day=?').get(account.parse(a),day).used
  return {dayUTC:day,reserved:used,limit:cfg[a]??null,remaining:cfg[a]===undefined?null:Math.max(0,cfg[a]-used)}
 }
 reserve(j,i,cost){
  const next=this.tx(()=>{
   const current=this.get(j.id)
   need(!current.hold,'Paused by user')
   need(current.shots[i]?.state==='preparing'&&current.reserved===j.reserved,'Shot already reserved or changed')
   need(Number.isSafeInteger(cost)&&cost>=0&&current.reserved+cost<=current.maxCredits&&cost<=(current.maxPerShot??current.maxCredits),'Invalid reservation')
   const daily=this.daily(current.account)
   need(daily.limit!==0&&(daily.remaining===null||daily.remaining>=cost),'Daily account cap reached. No new submission.')
   this.db.prepare('INSERT INTO reservations VALUES (?,?,?,?,?)').run(current.account,daily.dayUTC,current.id,i,cost)
   current.reserved+=cost
   Object.assign(current.shots[i],{cost,state:'submitted'})
   current.stage='waiting'
   this.save(current)
   return current
  })
  j.reserved=next.reserved;j.stage=next.stage
  Object.assign(j.shots[i],next.shots[i])
 }
 list(){return this.db.prepare('SELECT data FROM batch ORDER BY rowid DESC LIMIT 30').all().map(r=>this.info(JSON.parse(r.data)))}
 create(p){
  return this.tx(()=>{
   const spec=digest(JSON.stringify(p)),prev=this.db.prepare('SELECT * FROM batch WHERE k=?').get(p.key)
   if(prev){need(spec===prev.spec,'Key already used with different inputs');return {job:JSON.parse(prev.data),fresh:false}}
   const j={id:randomUUID(),created:new Date().toISOString(),...p,reserved:0,stage:'queued',shots:p.shots.map(s=>({...s,state:'queued'}))}
   this.db.prepare('INSERT INTO batch VALUES (?,?,?,?)').run(j.id,p.key,spec,JSON.stringify(j))
   return {job:j,fresh:true}
  })
 }
 info(j){return {id:j.id,...summary(j),created:j.created,hold:!!j.hold,progress:{completed:j.shots.filter(s=>s.state==='done').length,submitted:j.shots.filter(s=>s.state==='submitted').length,total:j.shots.length},remainingCap:j.maxCredits-j.reserved,stage:j.stage,reserved:j.reserved,issue:j.issue,results:j.shots.map(({state,cost,project,file,video},i)=>({shot:i+1,state,cost,project,file,video}))}}
 lock(a,id){
  this.tx(()=>{
   const r=this.db.prepare('SELECT * FROM busy WHERE account=?').get(a)
   if(r){let live=true;try{process.kill(r.pid,0)}catch(e){if(e.code==='ESRCH')live=false}
    need(!live,'Profile busy. Finish the existing task first.');this.db.prepare('DELETE FROM busy WHERE account=?').run(a)
   }
   this.db.prepare('INSERT INTO busy VALUES (?,?,?)').run(a,process.pid,id)
  })
 }
 unlock(a,id){this.db.prepare('DELETE FROM busy WHERE account=? AND id=? AND pid=?').run(a,id,process.pid)}
 pause(id){return this.tx(()=>{let j=this.get(id);j.hold=true;this.save(j);return {hold:true,id}})}
 update(j){this.tx(()=>{j.hold=this.get(j.id).hold;this.save(j)})}
}
