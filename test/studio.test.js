import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {randomUUID} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {setTimeout as sleep} from 'node:timers/promises'
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'flow-studio-'))
process.env.ROOHFRAME_TEST=dir
const {Store,validate,input,home,readImage}=await import('../src/core.js')
assert.equal(dir,home)
const {audioPlan,split,direct,sheet,renderStatus,launchEdit,finish}=await import('../src/studio.js')
const {preview,authorized,waitJob,verify}=await import('../src/production.js')
const {start}=await import('../src/jobs.js')
const {db}=await import('../src/link.js')
const store=new Store()
const ff=(...args)=>execFileSync('ffmpeg',['-nostdin','-v','error','-xerror','-threads','2',...args],{windowsHide:true})
const audio='sample.wav',track=path.join(input,audio)
const base={key:'director-01',account:'pro1',maxCredits:20,continuity:'The same small red bird.',aspect:'16:9',actions:['Lift off','Land at dusk'],linkFrames:true}
const template={account:'pro1',key:'check-run',maxCredits:0}
let timing,compiled,job
test('Plan even lengths including tails, pause bias, 100 shot cap and ingredients',()=>{
 assert.deepEqual(split(9.5,[[5.85,6.1]]).map(x=>x.seconds),[6,4])
 assert.deepEqual(split(10,[],'ingredients').map(x=>x.seconds),[8,8])
 assert.equal(split(799.9).length,100)
 for(let i=1;i<=800;i++){
  const t=split(i)
  assert.equal(t.at(-1).end,i)
  assert(t.every(x=>[4,6,8].includes(x.seconds)&&x.start<x.end))
 }
})
test('Reject unsupported Lite requests and invalid frame chains',()=>{
 const first={prompt:'Fly away',seconds:4}
 const linked={...first,mode:'frames',continuePrevious:true}
 for(const shots of [[linked],[first,{...linked,aspect:'16:9'}],[first,{...linked,images:['foo.jpg']}],[{...first,mode:'ingredients',images:['a.png']}]])
  assert.throws(()=>validate({...template,shots}))
 assert.throws(()=>validate({...template,deferPending:true,shots:[first,linked]}))
})
test('Audio analysis detects actual quiet break and rejects traversal or changed audio',async()=>{
 ff('-f','lavfi','-i','sine=frequency=440:sample_rate=48000:duration=9.37','-af',"volume=0:enable='between(t,5.7,6.3)'",track)
 await assert.rejects(audioPlan({audio:'../sample.wav'}))
 timing=await audioPlan({audio})
 assert.equal(timing.shots,2)
 assert.equal(timing.timeline[0].end,6)
 assert.equal(timing.trimTailSeconds,.63)
 assert.equal(timing.detectedPauses,1)
 await assert.rejects(direct({...base,audio,audioHash:'0'.repeat(64)}),/Recording changed/)
 await assert.rejects(direct({...base,audio,audioHash:timing.audioHash,actions:['One only']}),/exactly 2/)
})
test('Cross-shot carry is explicit, hash bound, local and replay safe',async()=>{
 compiled=await direct({...base,audio,audioHash:timing.audioHash})
 assert.equal(compiled.review.planId,preview(compiled.request).planId)
 assert.equal(compiled.request.shots[1].mode,'frames')
 assert(!JSON.stringify(compiled.request).includes(audio))
 assert.deepEqual(compiled.review.linkedUploads,[{fromShot:1,toShot:2}])
 const request=authorized(compiled.request,compiled.review.planId)
 job=store.create(request).job
 const calls=[]
 const adapter={openBrowser:async()=>({p:{},close:async()=>{}}),checkPage:async()=>({workspace:true}),
 newProject:async()=> 'local-test', prepare:async(p,s)=>{
  if(calls.length===1){
   assert.equal(s.images.length,1)
   assert.equal(readImage(s.images[0]).hash,s.hashes[0])
  }
  return 10
 },submitOnce:async(p,s)=>calls.push(s.prompt),
 download:async(p,s,out)=>ff('-f','lavfi','-i','testsrc2=size='+(calls.length===1?'192x108:rate=24':'320x180:rate=30')+':duration='+s.seconds,'-c:v','libx264','-threads','2','-pix_fmt','yuv420p','-f','mp4',out)}
 await start(store,job.id,{},adapter)
 job=store.get(job.id)
 assert.equal(job.stage,'done',job.issue)
 assert.equal(calls.length,2)
 assert.equal(store.create(request).fresh,false)
 assert(job.shots[1].link.name.endsWith('.png'))
 assert(verify(job).every(x=>x.valid))
 const progress=[]
 await waitJob(store,job.id,1,(n,total)=>progress.push([n,total]))
 assert.deepEqual(progress,[[2,2]])
})
test('Contact sheet reads completed media in order',async()=>{
 const result=await sheet(job)
 assert.equal(result.shots,2)
 assert(fs.statSync(result.file).size>500)
 const last=await sheet(job,2,1)
 assert.equal(last.last,2)
 assert.equal(last.shots,1)
 assert(!last.more)
 await assert.rejects(sheet(job,3,1))
})
test('Detached edit normalizes clips, retains audio duration and trims final video',async()=>{
 const args={id:job.id,audio,audioHash:timing.audioHash,size:'preview'}
 const {renderId}=await launchEdit(job,args)
 let result
 for(let i=0;i<125;i++){
  await sleep(300)
  result=renderStatus(job,renderId)
  if(!['running','queued'].includes(result.state))break
 }
 assert.equal(result.state,'done',JSON.stringify(result))
 assert.equal(result.frames,282)
 assert.equal(result.video.width,960)
 assert.equal(result.video.height,540)
 assert(Math.abs(result.audioSeconds-9.37)<.04)
 ff('-i',result.file,'-f','null','-')
})
test('Changed MP4 or voice track cannot silently replace verified inputs',async()=>{
 const args={id:job.id,audio,audioHash:timing.audioHash,size:'preview'}
 fs.appendFileSync(job.shots[0].file,'changed')
 assert(!verify(job)[0].valid)
 const rid=randomUUID()
 await assert.rejects(finish(job,args,rid),/Clip changed/)
 assert.equal(renderStatus(job,rid).state,'failed')
 fs.appendFileSync(track,'changed')
 assert.throws(()=>launchEdit(job,args),/Audio changed/)
})
test('Daily cap covers multiple batches and holds disputed charges without another click',async()=>{
 const policy=path.join(home,'limits.json')
 const mock={openBrowser:async()=>({p:{},close:async()=>{}}),checkPage:async()=>({workspace:true}),newProject:async()=>'test',prepare:async()=>10,submitOnce:async()=>{clicks++;throw Error('No confirmation')}}
 const create=()=>store.create(validate({...template,account:'pro2',maxCredits:100,key:randomUUID(),shots:[{prompt:'Solo bird'}]})).job
 let clicks=0
 fs.writeFileSync(policy,JSON.stringify({pro2:15}))
 const first=create(),second=create()
 await start(store,first.id,{},mock)
 await start(store,second.id,{},mock)
 assert.equal(clicks,1)
 assert.equal(store.daily('pro2').remaining,5)
 assert.equal(store.get(second.id).reserved,0)
 assert.match(store.get(second.id).issue,/Daily account cap/)
 assert.equal(store.daily('pro2','2000-01-01').reserved,0)
 assert.equal(store.daily('pro1').limit,null)
 fs.writeFileSync(policy,JSON.stringify({pro2:0}))
 await start(store,second.id,{},{...mock,prepare:async()=>assert.fail('no upload')})
 assert.match(store.get(second.id).issue,/Daily account cap/)
 fs.unlinkSync(policy)
})
test.after(()=>{
 db.close();store.db.close()
 if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('flow-studio-'))fs.rmSync(dir,{recursive:true,force:true})
})
