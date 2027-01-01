import fs from 'node:fs'
import path from 'node:path'
import {randomUUID} from 'node:crypto'
import {execFile,spawnSync} from 'node:child_process'
import {promisify} from 'node:util'
import {setTimeout as sleep} from 'node:timers/promises'
import {z} from 'zod'
import {account,scene,plan,validate,summary,digest,need,probe,home,output,browserPath} from './core.js'
import {status} from './link.js'
import {bindings} from './existing.js'

export function preview(spec){
 const parsed=validate(spec)
 let from=0
 const timeline=parsed.shots.map(({seconds,model,aspect,mode,images},i)=>{
  const start=from;from+=seconds
  return {shot:i+1,start,end:from,model,aspect,mode,images}
 })
 return {...summary(parsed),planId:digest(JSON.stringify(parsed)),timeline,
  capAtMaxPerShot:parsed.maxPerShot===undefined?null:parsed.shots.length*parsed.maxPerShot,
  mixedAspect:new Set(parsed.shots.map(s=>s.aspect)).size>1,
  liveQuote:false}
}
export function authorized(spec,planId){
 const parsed=validate(spec)
 need(digest(JSON.stringify(parsed))===planId,'Plan changed. Run flow_plan again and review any changes before authorizing.')
 return {...parsed,engine:'extension'}
}
const beat=z.object({action:z.string().trim().min(2).max(1900),camera:z.string().trim().max(350).optional(),endPose:z.string().trim().max(350).optional(),seconds:scene.shape.seconds,images:scene.shape.images,continuePrevious:scene.shape.continuePrevious,mode:scene.shape.mode}).strict()
export const story=plan.omit({shots:true}).extend({continuity:z.string().trim().min(2).max(650),aspect:scene.shape.aspect,model:scene.shape.model,beats:z.array(beat).min(1).max(100)})
export function storyboard(args){
 const {continuity,aspect,model,beats,...cfg}=story.parse(args)
 const shots=beats.map(({action,camera,endPose,...rest})=>({...rest,mode:rest.continuePrevious?'frames':rest.mode,aspect,model,prompt:[continuity,action,camera&&'Camera: '+camera,endPose&&'End pose: '+endPose].filter(Boolean).join('\n')}))
 const request=plan.parse({...cfg,shots})
 return {request,review:preview(request)}
}
export function health(){
 const labels=bindings()
 return {version:'4.1.0',platform:process.platform,node:process.versions.node,chromeDetected:!!browserPath(),
  ffmpeg:spawnSync('ffmpeg',['-version'],{windowsHide:true,timeout:4000}).status===0,
  ffprobe:spawnSync('ffprobe',['-version'],{windowsHide:true,timeout:4000}).status===0,
  localHostManifest:fs.existsSync(path.join(home,'native.json')),
  profiles:account.options.map(a=>({account:a,configured:!!labels[a],transport:status(a).mode,connected:status(a).connected})),
  liveAccountChecked:false,creditSpend:0}
}
export function budget(store,a){
 const entries=store.db.prepare('SELECT data FROM batch').all().map(r=>JSON.parse(r.data)).filter(j=>j.account===a)
 const last=bindings()[a]
 return {account:a,daily:store.daily(a),jobs:entries.length,activeOrPaused:entries.filter(j=>j.stage!=='done').length,
  reservedAllTime:entries.reduce((s,j)=>s+j.reserved,0),
  pendingReservations:entries.flatMap(j=>j.shots).filter(s=>s.state==='submitted').reduce((s,v)=>s+(v.cost||0),0),
  lastObserved:last?.credits??null,asOf:last?.observedAt??null,
  note:'Reservations reflect clicks or uncertain intent. Use flow_check for a fresh balance.'}
}
export async function waitJob(store,id,seconds,progress=async()=>{},signal){
 const until=Date.now()+seconds*1000
 let j,last=-1
 do{
  signal?.throwIfAborted()
  j=store.get(id)
  const done=j.shots.filter(s=>s.state==='done').length
  if(done>last){await progress(done,j.shots.length,j.stage);last=done}
  if(['paused','done'].includes(j.stage)||Date.now()>=until)break
  await sleep(700)
 }while(true)
 return store.info(j)
}
export function media(j,i){
 const s=j.shots[i]
 need(s?.state==='done','Shot '+(i+1)+' is not complete')
 const f=path.join(output,j.id,String(i+1).padStart(3,'0')+'.mp4')
 need(s.file===f&&fs.existsSync(f)&&fs.lstatSync(f).isFile()&&fs.realpathSync(f)===path.join(fs.realpathSync(output),j.id,path.basename(f)),'Missing or untrusted shot '+(i+1))
 if(s.clipHash)need(digest(fs.readFileSync(f))===s.clipHash,'Clip changed since collection')
 const v=probe(f)
 const aspect=s.aspect==='9:16'?9/16:16/9
 need(Math.abs(v.width/v.height-aspect)<0.04&&(j.engine==='local'||Math.abs(v.seconds-s.seconds)<1.1),'Wrong dimensions or length for shot '+(i+1))
 return {file:f,shot:i+1,...v}
}
export function verify(j){
 return j.shots.map((s,i)=>{
  try{return {...media(j,i),valid:true}}
  catch(e){return {shot:i+1,valid:false,state:s.state,reason:e.message}}
 })
}
const execute=promisify(execFile)
export async function assemble(j,selection){
 const order=selection??j.shots.map((_,i)=>i+1)
 need(new Set(order).size===order.length,'Duplicate shot numbers')
 const inputs=order.map(i=>media(j,i-1))
 const dir=path.join(output,j.id)
 const name='cut-'+randomUUID()
 const file=path.join(dir,name+'.mp4'),list=path.join(dir,name+'.ffconcat')
 const partial=path.join(dir,name+'.part.mp4')
 // Copy H.264. Rebuild the audio timeline to absorb per-clip AAC priming at cuts.
 let reference
 for(const input of inputs){
  const r=await execute('ffprobe',['-v','error','-show_entries','stream=codec_type,codec_name,width,height,pix_fmt,r_frame_rate,time_base,sample_rate,channels','-of','json',input.file],{timeout:10000,windowsHide:true})
  const streams=JSON.parse(r.stdout).streams
  need(streams.filter(s=>s.codec_type==='video'&&s.codec_name==='h264').length===1&&streams.every(s=>s.codec_type==='video'||s.codec_name==='aac'),'Expected H.264 MP4 with optional AAC')
  const signature=JSON.stringify(streams)
  reference??=signature
  need(signature===reference,'Clips have different stream settings. Select matching clips or normalize in an editor.')
 }
 fs.writeFileSync(list,'ffconcat version 1.0\n'+inputs.map(x=>'file '+path.basename(x.file)).join('\n')+'\n',{flag:'wx'})
 try{
  await execute('ffmpeg',['-v','error','-n','-xerror','-f','concat','-safe','1','-i',list,'-map','0:v:0','-map','0:a:0?','-c:v','copy','-af','aresample=async=1:first_pts=0:min_hard_comp=0.001','-c:a','aac','-b:a','192k','-movflags','+faststart',partial],{windowsHide:true,timeout:90000})
  const info=probe(partial)
  need(Math.abs(info.seconds-inputs.reduce((t,x)=>t+x.seconds,0))<.1+inputs.length*.06,'Export length mismatch')
  fs.renameSync(partial,file)
  return {file,order,...info}
 }finally{for(const f of [list,partial])if(fs.existsSync(f))fs.unlinkSync(f)}
}

