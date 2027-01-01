import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {execFileSync} from 'node:child_process'
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rf-studio4-'))
process.env.ROOHFRAME_TEST=dir
const {Store,input,output,home,digest}=await import('../src/core.js')
assert.equal(home,dir)
const store=new Store()
const {db}=await import('../src/link.js')
const {characters,saveCharacter,cast,importClips,audit}=await import('../src/library.js')
const {validateCues,saveCaptions,captionStatus,setStatus,loadCaptions}=await import('../src/captions.js')
const {audioPlan,finish}=await import('../src/studio.js')
const {serve}=await import('../src/dashboard.js')
const ff=(...args)=>execFileSync('ffmpeg',['-hide_banner','-nostdin','-n','-v','error','-xerror','-threads','2',...args],{windowsHide:true,maxBuffer:2*1024*1024})
const data={key:'demo',files:['sky.mp4','lake.mp4']}
const photo=path.join(input,'bird.png')
const track='speech.wav'
let job,voice,bed,captions,edit
test('Private cast checks every reference before planning and never overwrites',()=>{
 ff('-f','lavfi','-i','color=orange:s=120x120','-frames:v','1',photo)
 const spec={name:'bird-v1',description:'An ivory paper crane',images:['bird.png']}
 saveCharacter(spec)
 assert.throws(()=>saveCharacter(spec))
 const request={name:spec.name,key:'bird-flight',account:'pro1',actions:['open wings','fly away'],maxCredits:0,linkFrames:true}
 const result=cast(request)
 assert.deepEqual(result.review.uploads,['bird.png'])
 assert(result.request.shots[1].continuePrevious)
 fs.appendFileSync(photo,'change')
 assert(!characters().items[0].ready)
 assert.throws(()=>cast(request),/changed/)
 assert.throws(()=>saveCharacter({...spec,name:'../../bird'}))
})
test('Local clip import binds order and creates a job that cannot run on Flow',()=>{
 ff('-f','lavfi','-i','color=black:s=320x180:r=24:d=1.6','-c:v','libx264','-threads','2',path.join(input,data.files[0]))
 ff('-f','lavfi','-i','testsrc2=s=192x108:r=30:d=2.5','-c:v','libx264','-threads','2',path.join(input,data.files[1]))
 job=store.get(importClips(store,data).id)
 assert.equal(job.stage,'done')
 assert.equal(job.engine,'local')
 assert.equal(job.reserved,0)
 assert.equal(importClips(store,data).id,job.id)
 assert.throws(()=>importClips(store,{...data,files:data.files.slice().reverse()}))
 assert.throws(()=>importClips(store,{key:'bad',files:['../sky.mp4']}))
})
test('QA finds both black and frozen material and reads healthy video',async()=>{
 const info=await audit(job)
 assert(info.checks.every(c=>c.decoded))
 assert(info.checks[0].black.length&&info.checks[0].still.length)
 assert(!info.checks[1].review)
})
test('Captions, hash binding and overlap checks preserve Hindi',async()=>{
 ff('-f','lavfi','-i','sine=frequency=440:duration=3.5',path.join(input,track))
 ff('-f','lavfi','-i','sine=frequency=110:duration=1.1',path.join(input,'music.wav'))
 voice=await audioPlan({audio:track})
 bed=await audioPlan({audio:'music.wav'})
 const cues=[{start:0,end:1.85,text:'आसमान के पार'},{start:1.85,end:3.4,text:'चलो उड़ चलें'}]
 captions=saveCaptions({audioHash:voice.audioHash,cues},voice.seconds)
 setStatus(captions.captionId,captions)
 assert.deepEqual(captionStatus(captions.captionId).cues,cues)
 assert(fs.readFileSync(captions.srt,'utf8').includes('आसमान'))
 assert.throws(()=>validateCues(cues.slice().reverse(),4))
 assert.throws(()=>validateCues(cues,2))
 assert.throws(()=>loadCaptions({...captions,audioHash:bed.audioHash},4))
 assert.throws(()=>loadCaptions({...captions,captionHash:'0'.repeat(64)},4))
})
test('Local final edit with timed captions, dip and music bed fully decodes',async()=>{
 const args={id:job.id,audio:track,audioHash:voice.audioHash,captionId:captions.captionId,captionHash:captions.captionHash,bed:'music.wav',bedHash:bed.audioHash,size:'preview',transition:'dip'}
 edit=await finish(job,args,randomUUID())
 assert.equal(edit.frames,105)
 assert(Math.abs(edit.audioSeconds-3.5)<.055)
 ff('-i',edit.file,'-f','null','-')
 const pixels=ff('-ss','0.6','-i',edit.file,'-vf','crop=960:260:0:280,format=gray','-frames:v','1','-f','rawvideo','-')
 assert(pixels.some(v=>v>180),'No bright caption on black')
 await assert.rejects(finish(job,{...args,bedHash:'0'.repeat(64)},randomUUID()),/Music track changed/)
})
test('Loopback dashboard is read-only, supports range playback and hides private paths',async()=>{
 const {url,host}=await serve(store)
 try{
  assert.equal(host.address().address,'127.0.0.1')
  const s=await (await fetch(url+'state')).json()
  assert(!JSON.stringify(s).includes(dir))
  assert.equal(s.jobs[0].id,job.id)
  assert.equal(s.captions[0].count,2)
  assert.equal((await fetch(url+'state',{method:'POST'})).status,404)
  assert.equal((await fetch(new URL('/state',url))).status,404)
  assert.equal((await fetch(url+'state/../private')).status,404)
  const r=await fetch(url+job.id+'/'+path.basename(edit.file),{headers:{range:'bytes=0-31'}})
  assert.equal(r.status,206);assert.equal((await r.arrayBuffer()).byteLength,32)
  assert.equal((await fetch(url+path.basename(captions.srt))).status,200)
 }finally{host.close();host.closeAllConnections()}
})
test('Handoff routes local, paid, pending and paused work without replay or private data',async()=>{
 const {handoff}=await import('../src/handoff.js')
 const pending={...job,engine:'extension',hold:false,stage:'paused',maxCredits:10,reserved:10,shots:[{state:'submitted',prompt:'private-phrase',project:'private-url'}]}
 const info=handoff(pending)
 assert.equal(info.next,'flow_collect')
 assert.equal(info.canAuthorizeSpend,false)
 assert.equal(info.credits.remaining,0)
 assert(!JSON.stringify(info).includes('private'))
 assert.equal(handoff({...pending,stage:'waiting'}).next,'flow_wait')
 assert.equal(handoff({...pending,shots:[{state:'queued'}]}).next,'flow_status')
 assert.equal(handoff({...job,stage:'paused'}).role,'flow-editor')
 assert.equal(handoff(job).role,'flow-reviewer')
})
test('Frame sampling includes both endpoints and identifies a silent shot',async()=>{
 const {review}=await import('../src/review.js')
 const r=await review(job,2)
 assert.equal(r.frames,75)
 assert.equal(r.audio,null)
 assert.equal(r.indices[0],0)
 assert.equal(r.indices.at(-1),74)
 assert.equal(r.indices.length,8)
 assert(fs.statSync(r.file).size>100)
 await assert.rejects(review(job,3),/not complete/)
})
test('Screening session associates playback with the requested media only',async()=>{
 const viewer=await serve(store)
 const {url,host}=viewer
 try{
  viewer.screen(job.id)
  assert.equal((await (await fetch(url+'screening')).json()).focus,job.id)
  assert.equal((await fetch(url+'started/'+job.id)).status,404)
  const bad=await fetch(url+job.id+'/001.mp4',{headers:{range:'bytes=999999999-'}})
  assert.equal(bad.status,416)
  assert.equal(viewer.playing(),null)
  const r=await fetch(url+job.id+'/001.mp4',{headers:{range:'bytes=0-15'}})
  assert.equal((await r.arrayBuffer()).byteLength,16)
  assert.equal(viewer.playing(),job.id)
  assert.equal((await fetch(url+'started/'+job.id)).status,204)
  assert.equal(viewer.activity().started,job.id)
 }finally{host.close();host.closeAllConnections()}
})
test.after(()=>{
 store.db.close();db.close()
 if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('rf-studio4-'))fs.rmSync(dir,{recursive:true,force:true})
})
