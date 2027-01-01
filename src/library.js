import fs from 'node:fs'
import path from 'node:path'
import {execFileSync,execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {randomUUID} from 'node:crypto'
import {z} from 'zod'
import {home,need,input,output,readImage,digest,plan,scene,probe} from './core.js'
import {preview,media} from './production.js'

const slug=z.string().regex(/^[a-z][a-z0-9_-]{1,47}$/)
export const character=z.object({name:slug,description:z.string().trim().min(3).max(650),images:scene.shape.images}).strict()
const location=name=>path.join(home,'cast-'+slug.parse(name)+'.json')
export function saveCharacter(raw){
 const c=character.parse(raw)
 const hashes=c.images.map(n=>readImage(n).hash)
 const item={...c,hashes,created:new Date().toISOString()}
 need(!fs.existsSync(location(c.name)),'Name in use. Give the updated character a new versioned name.')
 fs.writeFileSync(location(c.name),JSON.stringify(item,null,2),{flag:'wx',mode:0o600})
 return item
}
function getCharacter(name){
 const file=location(name)
 need(fs.existsSync(file)&&fs.lstatSync(file).isFile(),'Unknown character')
 const saved=JSON.parse(fs.readFileSync(file))
 const c=character.parse({name,description:saved.description,images:saved.images})
 need(c.images.every((n,i)=>readImage(n).hash===saved.hashes[i]),'Character image changed. Save a new version.')
 return c
}
export function characters(){
 const items=fs.readdirSync(home).filter(x=>/^cast-[a-z][a-z0-9_-]{1,47}\.json$/.test(x)).map(f=>{
  const name=f.slice(5,-5)
  try{return {...getCharacter(name),ready:true}}catch{return {name,ready:false}}
 })
 return {items}
}
export const castSpec=plan.omit({shots:true,deferPending:true}).extend({name:slug,aspect:scene.shape.aspect,actions:z.array(z.string().trim().min(2).max(2600)).min(1).max(100),linkFrames:z.boolean().default(false)})
export function cast(raw){
 const {name,actions,aspect,linkFrames,...batch}=castSpec.parse(raw)
 const c=getCharacter(name)
 const shots=actions.map((action,i)=>{
  const linked=linkFrames&&i>0
  return {aspect,seconds:8,prompt:c.description+'\n'+action,mode:linked?'frames':c.images.length?'ingredients':'text',images:linked?[]:c.images,...(linked?{continuePrevious:true}:{})}
 })
 const request=plan.parse({...batch,shots})
 return {request,review:preview(request)}
}

export const localSpec=z.object({key:plan.shape.key,files:z.array(z.string().max(180).regex(/^[^\\/:*?"<>|\x00-\x1f]+\.mp4$/i)).min(1).max(100)}).strict()
const localOptions={windowsHide:true,timeout:25000,encoding:'utf8'}
export function importClips(store,raw){
 const {files,key}=localSpec.parse(raw)
 const shots=files.map(name=>{
  const f=path.join(input,name)
  need(fs.existsSync(f)&&fs.lstatSync(f).isFile()&&fs.statSync(f).size<=128*1024*1024&&path.dirname(fs.realpathSync(f))===fs.realpathSync(input),'Use regular MP4s up to 128 MiB from Input')
  const video=probe(f)
  const ratio=video.width/video.height
  const aspect=ratio>1?'16:9':'9:16'
  need(Math.abs(ratio-(aspect==='16:9'?16/9:9/16))<.035,'Expected 16:9 or 9:16')
  const st=JSON.parse(execFileSync('ffprobe',['-v','error','-protocol_whitelist','file','-f','mov','-select_streams','v:0','-show_entries','stream=duration','-of','json',f],localOptions)).streams[0]
  const seconds=Number(st.duration)
  need(Number.isFinite(seconds)&&seconds>=.25&&seconds<=120,'Use clips from 0.25 to 120 seconds')
  return {seconds,aspect,images:[],original:name,video,clipHash:digest(fs.readFileSync(f))}
 })
 need(shots.every(s=>s.aspect===shots[0].aspect),'Use matching orientations')
 need(shots.reduce((n,s)=>n+s.seconds,0)<=800,'Use at most 800 seconds per import')
 const spec={engine:'local',key,account:'local',maxCredits:0,shots}
 const staged=fs.mkdtempSync(path.join(output,'import-'))
 try{
  for(const [i,s] of shots.entries()){
   const file=path.join(staged,String(i+1).padStart(3,'0')+'.mp4')
   fs.copyFileSync(path.join(input,s.original),file,fs.constants.COPYFILE_EXCL)
   need(digest(fs.readFileSync(file))===s.clipHash,'Source changed during import')
  }
  const {job,fresh}=store.create(spec)
  if(!fresh&&job.stage==='done')return store.info(job)
  const dir=path.join(output,job.id)
  if(!fs.existsSync(dir))fs.renameSync(staged,dir)
  need(fs.lstatSync(dir).isDirectory(),'Invalid output directory')
  for(const [i,s] of job.shots.entries()){
   s.file=path.join(dir,String(i+1).padStart(3,'0')+'.mp4')
   s.state='done'
   media(job,i)
  }
  job.stage='done'
  store.save(job)
  fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify(store.info(job),null,2),{flag:'wx'})
  return store.info(job)
 }finally{
  if(fs.existsSync(staged)){
   for(const name of fs.readdirSync(staged))if(/^\d{3}\.mp4$/.test(name))fs.unlinkSync(path.join(staged,name))
   fs.rmdirSync(staged)
  }
 }
}
const execute=promisify(execFile)
export async function audit(job,first=1,limit=8){
 const clips=job.shots.slice(first-1,first-1+limit)
 need(clips.length,'No shots in this range')
 const checks=[]
 for(const [i] of clips.entries()){
  const shot=first+i
  try{
   const f=media(job,shot-1)
   const {stderr}=await execute('ffmpeg',['-nostdin','-v','info','-hide_banner','-nostats','-xerror','-threads','2','-protocol_whitelist','file','-f','mov','-i',f.file,'-map','0:v:0','-an','-vf','scale=240:-2,blackdetect=d=0.25:pix_th=0.10,freezedetect=n=-48dB:d=0.7','-f','null','-'],{...localOptions,maxBuffer:1024*1024})
   const black=[...stderr.matchAll(/black_start:(\S+)/g)].map(m=>Number(m[1]))
   const still=[...stderr.matchAll(/freeze_start: (\S+)/g)].map(m=>Number(m[1]))
   checks.push({shot,decoded:true,black,still,review:!!(black.length+still.length)})
  }catch(e){checks.push({shot,decoded:false,review:true,reason:e.message.split('\n')[0].slice(0,180)})}
 }
 return {checks,more:first+clips.length<=job.shots.length,note:'Times in seconds per shot. Review flags may be intentional holds or fades. Check identity and lips visually.'}
}
