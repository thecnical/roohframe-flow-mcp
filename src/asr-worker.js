import fs from 'node:fs'
import path from 'node:path'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {setStatus,saveCaptions} from './captions.js'
import {root,home,need,digest} from './core.js'
import {inspectAudio,protocol} from './studio.js'

const [id,raw]=process.argv.slice(2)
const exec=promisify(execFile)
let data=''
for await(const part of process.stdin)data+=part
if(data==='go'){
 let wav
 try{
  const {audio,audioHash,language}=JSON.parse(raw)
  const {file,seconds}=await inspectAudio(audio)
  need(audioHash===digest(fs.readFileSync(file)),'Voice track changed')
  const model=process.env.ROOHFRAME_ASR_MODEL||path.join(home,'asr')
  for(const f of ['config.json','tokenizer.json','model.bin'])need(fs.existsSync(path.join(model,f)),'Set up the local speech model first. See V4.md.')
  const venv=path.join(home,'python',process.platform==='win32'?'Scripts/python.exe':'bin/python')
  const py=process.env.ROOHFRAME_PYTHON||(fs.existsSync(venv)?venv:process.platform==='win32'?'python':'python3')
  wav=path.join(home,'voice-'+id+'.wav')
  await exec('ffmpeg',['-nostdin','-n','-v','error',...protocol,'-i',file,'-map','0:a:0','-ar','16000','-ac','1','-t','801',wav],{windowsHide:true,timeout:65000})
  need(audioHash===digest(fs.readFileSync(file)),'Voice track changed during decoding')
  const {stdout}=await exec(py,[path.join(root,'src/transcribe.py'),model,wav,language],{windowsHide:true,timeout:1800000,maxBuffer:6*1024*1024,env:{...process.env,HF_HUB_OFFLINE:'1',PYTHONUTF8:'1'}})
  const {words,language:detected}=JSON.parse(stdout)
  let group=[],cues=[]
  function flush(){
   if(!group.length)return
   const text=group.map(w=>w.word.trim()).join(' ').trim()
   const start=Math.max(cues.at(-1)?.end||0,group[0].start),end=Math.min(seconds,group.at(-1).end)
   if(text&&end-start>=.02)cues.push({start,end,text})
   group=[]
  }
  for(const w of words){
   if(!w.word.trim())continue
   if(group.length&&(w.start-group.at(-1).end>.42||group.length>=6||w.end-group[0].start>3.4||group.map(x=>x.word).join(' ').length+w.word.length>40))flush()
   group.push(w)
   if(/[.?!।]$/.test(w.word))flush()
  }
  flush()
  need(cues.length,'No speech cues detected. Review manually.')
  const info=saveCaptions({audioHash,cues},seconds,id,{draft:true,language:detected,words})
  setStatus(id,{...info,language:detected,wordCount:words.length})
 }catch(e){
  const reason=e.stderr?String(e.stderr).trim().split('\n').at(-1):e.message
  setStatus(id,{state:'failed',issue:reason.slice(0,240)})
 }finally{if(wav&&fs.existsSync(wav))fs.unlinkSync(wav)}
}
