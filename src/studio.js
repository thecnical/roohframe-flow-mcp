import fs from 'node:fs'
import path from 'node:path'
import {randomUUID} from 'node:crypto'
import {execFile,spawn} from 'node:child_process'
import {promisify} from 'node:util'
import {z} from 'zod'
import {account,scene,plan,digest,input,output,need,root,probe} from './core.js'
import {loadCaptions,ass} from './captions.js'
import {media,preview} from './production.js'

const exec=promisify(execFile)
const options={timeout:65000,windowsHide:true,maxBuffer:2*1024*1024}
const ff=(...args)=>exec('ffmpeg',['-nostdin','-hide_banner','-v','error','-xerror','-n',...args],options)
const size=z.enum(['preview','hd','full']).default('hd')
export const audioName=z.string().max(220).regex(/^[^\\/:*?"<>|\x00-\x1f]+\.(wav|mp3|m4a|aac|flac|ogg|opus)$/i)
const id=z.string().uuid()
const h=z.string().regex(/^[a-f0-9]{64}$/)
export const audioSpec=z.object({audio:audioName,strategy:z.enum(['pauses','fewest','ingredients']).default('pauses')}).strict()
export const directSpec=audioSpec.extend({audioHash:h,account,key:plan.shape.key,maxCredits:plan.shape.maxCredits,maxPerShot:plan.shape.maxPerShot,
 aspect:scene.shape.aspect,continuity:z.string().trim().min(2).max(650),actions:z.array(z.string().trim().min(2).max(2600)).min(1).max(100),
 linkFrames:z.boolean().default(false),references:scene.shape.images})
export const finishSpec=z.object({id,audio:audioName,audioHash:h,size,captionId:id.optional(),captionHash:h.optional(),
 transition:z.enum(['cut','dip']).default('cut'),bed:audioName.optional(),bedHash:h.optional(),bedDb:z.number().min(-48).max(-12).default(-24)}).strict()
export function audioPath(name){
 const file=path.join(input,audioName.parse(name))
 need(fs.existsSync(file)&&fs.lstatSync(file).isFile()&&path.dirname(fs.realpathSync(file))===fs.realpathSync(input),'Use a regular audio file directly in Input')
 need(fs.statSync(file).size<=128*1024*1024,'Audio exceeds 128 MiB')
 return file
}
export const protocol=['-protocol_whitelist','file','-format_whitelist','mp3,wav,flac,ogg,aac,mov,mp4,m4a,3gp,3g2,mj2']
export async function inspectAudio(name){
 const file=audioPath(name)
 const a=await exec('ffprobe',['-v','error',...protocol,'-select_streams','a:0','-show_entries','stream=codec_name,sample_rate,channels,duration:format=duration','-of','json',file],options)
 const {streams,format}=JSON.parse(a.stdout)
 need(streams?.[0],'No audio track')
 const duration=Number(streams[0].duration??format.duration)
 need(duration>0&&duration<=801,'Audio must be at most 800 decoded seconds')
 const result=await exec('ffmpeg',['-nostdin','-v','info',...protocol,'-i',file,'-map','0:a:0','-t','801','-af','silencedetect=noise=-36dB:d=0.22','-ar','8000','-ac','1','-f','s16le','-'],{...options,encoding:'buffer',maxBuffer:15*1024*1024})
 const measured=result.stdout.length/16000
 need(measured>0&&measured<=800,'Use a recording between 0 and 800 seconds')
 const breaks=[]
 let start
 for(const m of result.stderr.toString().matchAll(/silence_(start|end): ([\d.]+)/g)){
  if(m[1]==='start')start=Number(m[2])
  else if(start!==undefined){breaks.push([start,Number(m[2])]);start=undefined}
 }
 return {file,seconds:measured,codec:streams[0].codec_name,sampleRate:Number(streams[0].sample_rate),channels:streams[0].channels,breaks}
}
// Optimize on the supported 2-second grid. Avoid creating many short paid shots just to hit pauses.
export function split(seconds,breaks=[],strategy='pauses'){
 const target=Math.max(4,Math.ceil(seconds/2)*2)
 const total=strategy==='ingredients'?Math.ceil(seconds/8)*8:target
 const best=new Map([[0,{cost:0,durations:[]}]])
 for(let end=4;end<=total;end+=2){
  for(const len of strategy==='ingredients'?[8]:[8,6,4]){
   const prev=best.get(end-len)
   if(!prev||prev.durations.length>=100)continue
   const quiet=breaks.some(([a,b])=>a<=end&&end<=b)
   const cost=prev.cost+1+(strategy==='pauses'&&!quiet&&end!==total ? 0.35 : 0)
   if(!best.has(end)||cost<best.get(end).cost)best.set(end,{cost,durations:[...prev.durations,len]})
  }
 }
 let t=0
 return best.get(total).durations.map((duration,i)=>{
  const from=t;t+=duration
  return {shot:i+1,start:from,end:Math.min(seconds,t),seconds:duration,endsInPause:breaks.some(([a,b])=>a<=t&&t<=b)}
 })
}
export async function audioPlan(request){
 const {audio,strategy}=audioSpec.parse(request)
 const audioHash=digest(fs.readFileSync(audioPath(audio)))
 const {file,breaks,...details}=await inspectAudio(audio)
 need(audioHash===digest(fs.readFileSync(file)),'Audio changed during analysis')
 const timeline=split(details.seconds,breaks,strategy)
 const generationSeconds=timeline.reduce((n,x)=>n+x.seconds,0)
 return {audio,audioHash,strategy,...details,timeline,shots:timeline.length,generationSeconds,
  trimTailSeconds:Number((generationSeconds-details.seconds).toFixed(4)),detectedPauses:breaks.length,
  note:'Local only. These are duration and silence cues, not speech or lip alignment.'}
}
export async function direct(args){
 const p=directSpec.parse(args)
 const timing=await audioPlan({audio:p.audio,strategy:p.strategy})
 need(timing.audioHash===p.audioHash,'Recording changed. Recheck audio.')
 need(p.actions.length===timing.shots,'Provide exactly '+timing.shots+' shot actions')
 need(!p.references.length||p.strategy==='ingredients','References require the 8-second ingredients strategy')
 const shots=timing.timeline.map(({seconds},i)=>{
  const linked=i>0&&p.linkFrames
  const images=linked?[]:p.references
  return {prompt:p.continuity+'\n'+p.actions[i],seconds,aspect:p.aspect,model:'Veo 3.1 Lite',
    mode:linked?'frames':images.length?'ingredients':'text',images,...(linked?{continuePrevious:true}:{})}
 })
 const request=plan.parse({account:p.account,key:p.key,maxCredits:p.maxCredits,maxPerShot:p.maxPerShot,shots})
 return {request,review:preview(request),timing,uploadedAudio:false}
}
export async function sheet(job,first=1,limit=20){
 const files=job.shots.slice(first-1,first-1+limit).map((s,i)=>media(job,first-1+i))
 need(files.length,'No shots in this range')
 const dir=path.dirname(files[0].file),name='review-'+randomUUID()
 const thumbs=[]
 try{
  for(const item of files){
   const thumb=path.join(dir,name+'-'+(thumbs.length+1)+'.jpg')
   await ff('-threads','2','-ss',String(item.seconds/2),'-i',item.file,'-vf','scale=320:180:force_original_aspect_ratio=decrease,pad=320:180:(ow-iw)/2:(oh-ih)/2:color=0x142232,setsar=1','-frames:v','1','-q:v','2',thumb)
   thumbs.push(thumb)
  }
  const cols=Math.min(5,Math.ceil(Math.sqrt(thumbs.length))),rows=Math.ceil(thumbs.length/cols)
  const file=path.join(dir,name+'.jpg')
  await ff('-start_number','1','-i',path.join(dir,name+'-%d.jpg'),'-vf','tile='+cols+'x'+rows+':padding=4:margin=4:color=0x142232','-frames:v','1','-q:v','2',file)
  return {file,cols,rows,first,last:first+files.length-1,more:first+files.length<=job.shots.length,shots:files.length,order:'Shot midpoints in reading order'}
 }finally{for(const f of thumbs)fs.unlinkSync(f)}
}
export function renderDir(job){
 const dir=path.join(output,id.parse(job.id))
 need(fs.existsSync(dir)&&fs.lstatSync(dir).isDirectory()&&fs.realpathSync(dir)===path.join(fs.realpathSync(output),job.id),'No trusted output folder')
 return dir
}
export function renderStatus(job,renderId){
 const dir=renderDir(job)
 const f=path.join(dir,'edit-'+id.parse(renderId)+'.json')
 need(fs.existsSync(f)&&fs.lstatSync(f).isFile(),'Unknown edit')
 const result=JSON.parse(fs.readFileSync(f,'utf8'))
 if(['running','queued'].includes(result.state)&&result.pid){
  try{process.kill(result.pid,0)}catch(e){if(e.code==='ESRCH')return {...result,state:'interrupted'}}
 }
 return result
}
export function report(job,renderId,data){
 const file=path.join(renderDir(job),'edit-'+id.parse(renderId)+'.json')
 const next=file+'.'+randomUUID()
 fs.writeFileSync(next,JSON.stringify({job:job.id,renderId,...data},null,2),{flag:'wx'})
 fs.renameSync(next,file)
}
export function launchEdit(job,raw){
 const req=finishSpec.parse(raw)
 need(req.id===job.id&&job.stage==='done','Only a completed batch can be edited')
 need(req.audioHash===digest(fs.readFileSync(audioPath(req.audio))),'Audio changed. Check the selected file.')
 const renderId=randomUUID()
 const child=spawn(process.execPath,[path.join(root,'src/edit.js'),renderId,JSON.stringify(req)],{stdio:['pipe','ignore','ignore'],windowsHide:true,detached:true})
 return new Promise((resolve,reject)=>{
  child.once('error',reject)
  child.once('spawn',()=>{
   try{
    const info={state:'queued',pid:child.pid}
    report(job,renderId,info)
    child.stdin.end('go')
    child.unref()
    resolve({renderId,id:job.id,...info})
   }catch(e){child.stdin.end();reject(e)}
  })
 })
}
export async function finish(job,raw,renderId){
 const req=finishSpec.parse(raw)
 const dir=renderDir(job),name='edit-'+id.parse(renderId)
 const base={pid:process.pid,size:req.size}
 const update=data=>report(job,renderId,{...base,...data})
 const scratch=fs.mkdtempSync(path.join(dir,'work-'))
 try{
  need(job.stage==='done'&&job.id===req.id,'Incomplete batch')
  update({state:'running',done:0,total:job.shots.length})
  const track=await inspectAudio(req.audio)
  need(digest(fs.readFileSync(track.file))===req.audioHash,'Recording changed before rendering')
  need(!!req.captionId===!!req.captionHash,'Provide both captionId and captionHash')
  need(!!req.bed===!!req.bedHash,'Provide both bed and bedHash')
  const music=req.bed?audioPath(req.bed):null
  if(music)need(digest(fs.readFileSync(music))===req.bedHash,'Music track changed')
  const cues=req.captionId?loadCaptions(req,track.seconds):null
  const frames=Math.ceil(track.seconds*30-1e-8)
  const total=job.shots.reduce((n,s)=>n+s.seconds,0)
  need(frames<=Math.ceil(total*30-1e-8)&&frames>Math.round((total-job.shots.at(-1).seconds)*30),'Duration mismatch. Re-plan or select the original recording.')
  const w={preview:540,hd:720,full:1080}[req.size],long=w*16/9
  const [width,height]=job.shots[0].aspect==='9:16'?[w,long]:[long,w]
  const list=[]
  let offset=0,elapsed=0
  if(cues)fs.copyFileSync(path.join(root,'fonts','Kalam-Bold.ttf'),path.join(scratch,'Kalam-Bold.ttf'))
  for(const [i,s] of job.shots.entries()){
   const src=media(job,i)
   need(s.aspect===job.shots[0].aspect,'All shots must have the same aspect')
   elapsed+=s.seconds
   const count=i===job.shots.length-1?frames-offset:Math.round(elapsed*30)-offset
   need(count>0,'No remaining frames')
   const out=String(i+1).padStart(3,'0')+'.mp4'
   let filter='fps=30,scale='+width+':'+height+':force_original_aspect_ratio=decrease:force_divisible_by=2,pad='+width+':'+height+':(ow-iw)/2:(oh-ih)/2,setsar=1,tpad=stop_mode=clone:stop_duration=1.2,format=yuv420p'
   if(req.transition==='dip'&&count>10){
    if(i>0)filter+=',fade=t=in:s=0:n=4'
    if(i<job.shots.length-1)filter+=',fade=t=out:s='+(count-4)+':n=4'
   }
   if(cues){
    const local=cues.filter(c=>c.start<(offset+count)/30&&c.end>offset/30)
     .map(c=>({...c,start:Math.max(0,c.start-offset/30),end:c.end-offset/30}))
    if(local.length){
     fs.writeFileSync(path.join(scratch,'track.ass'),ass(local,width,height))
     filter+=',ass=track.ass:fontsdir=.'
    }
   }
   await exec('ffmpeg',['-nostdin','-hide_banner','-v','error','-xerror','-n','-threads','2','-protocol_whitelist','file','-f','mov','-i',src.file,'-map','0:v:0','-an','-vf',filter,'-frames:v',String(count),'-c:v','libx264','-threads','4','-preset','veryfast','-crf',req.size==='preview'?'24':'18',path.join(scratch,out)],{...options,cwd:scratch,timeout:300000})
   list.push('file '+out)
   offset+=count
   update({state:'running',done:i+1,total:job.shots.length})
  }
  const concat=path.join(scratch,'shots.ffconcat')
  fs.writeFileSync(concat,'ffconcat version 1.0\n'+list.join('\n')+'\n')
  const tmp=path.join(scratch,'master.mp4')
  const mix=music?[...protocol,'-stream_loop','-1','-i',music,'-filter_complex',
    '[1:a:0]asetpts=PTS-STARTPTS[voice];[2:a:0]asetpts=PTS-STARTPTS,volume='+req.bedDb+'dB,afade=t=out:st='+Math.max(0,track.seconds-.5)+':d=0.5[music];[voice][music]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.93:level=false:latency=true[mixed]',
    '-map','0:v:0','-map','[mixed]']:['-map','0:v:0','-map','1:a:0','-af','asetpts=PTS-STARTPTS']
  await ff('-f','concat','-safe','1','-i',concat,...protocol,'-i',track.file,...mix,'-c:v','copy','-c:a','aac','-ar','48000','-b:a','192k','-movflags','+faststart',tmp)
  if(music)need(digest(fs.readFileSync(music))===req.bedHash,'Music changed during rendering')
  need(digest(fs.readFileSync(track.file))===req.audioHash,'Audio changed during the edit')
  const out=JSON.parse((await exec('ffprobe',['-v','error','-show_entries','stream=codec_name,duration,width,height,nb_frames','-of','json',tmp],options)).stdout)
  const [v,a]=out.streams
  need(v.codec_name==='h264'&&a?.codec_name==='aac'&&Number(v.nb_frames)===frames&&v.width===width&&v.height===height&&Math.abs(+a.duration-track.seconds)<.055&&Math.abs(+v.duration- +a.duration)<.06,'Final stream or duration check failed')
  const file=path.join(dir,name+'.mp4')
  fs.renameSync(tmp,file)
  const result={state:'done',file,captionId:req.captionId,transition:req.transition,bedDb:music?req.bedDb:null,frames,video:probe(file),audioSeconds:+a.duration,audioHash:req.audioHash}
  update(result)
  return result
 }catch(e){update({state:'failed',issue:e.message.split('\n')[0].slice(0,300)});throw e}
 finally{
  for(const entry of fs.readdirSync(scratch))if(/^(?:\d{3}\.mp4|shots\.ffconcat|track\.ass|Kalam-Bold\.ttf|master\.mp4)$/.test(entry))fs.unlinkSync(path.join(scratch,entry))
  fs.rmdirSync(scratch)
 }
}
