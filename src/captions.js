import path from 'node:path'
import fs from 'node:fs'
import {randomUUID} from 'node:crypto'
import {spawn} from 'node:child_process'
import {z} from 'zod'
import {output,root,need,digest} from './core.js'

const uuid=z.string().uuid()
const hash=z.string().regex(/^[a-f0-9]{64}$/)
const cue=z.object({start:z.number().min(0),end:z.number().positive(),text:z.string().trim().min(1).max(100).regex(/^[^\x00-\x1f{}\\]+$/)}).strict()
export const captionSpec=z.object({audioHash:hash,cues:z.array(cue).min(1).max(5000)}).strict()
const base=id=>path.join(output,'captions-'+uuid.parse(id))
export function validateCues(cues,duration){
 const parsed=z.array(cue).nonempty().parse(cues)
 let last=0
 for(const item of parsed){
  need(item.start>=last&&item.end-item.start>=.02&&item.end<=duration+.001,'Check overlap, order and audio length at '+item.start)
  last=item.end
 }
 return parsed
}
const stamp=sec=>new Date(Math.round(sec*1000)).toISOString().slice(11,23).replace('.',',')
export function saveCaptions(raw,seconds,id=randomUUID(),extras={}){
 const {audioHash,cues}=captionSpec.parse(raw)
 validateCues(cues,seconds)
 const prefix=base(id)
 const text=cues.map(({start,end,text},i)=>[i+1,stamp(start)+' --> '+stamp(end),text,''].join('\n')).join('\n')
 fs.writeFileSync(prefix+'.srt',text,{flag:'wx',mode:0o600})
 const payload={audioHash,cues,...extras}
 const json=JSON.stringify(payload,null,2)
 fs.writeFileSync(prefix+'.json',json,{flag:'wx',mode:0o600})
 return {captionId:id,state:'done',audioHash,captionHash:digest(json),count:cues.length,srt:prefix+'.srt',json:prefix+'.json',draft:!!extras.draft}
}
export function loadCaptions(spec,duration){
 const file=base(spec.captionId)+'.json'
 need(fs.existsSync(file)&&fs.lstatSync(file).isFile(),'No completed caption track')
 const data=fs.readFileSync(file,'utf8')
 need(digest(data)===spec.captionHash,'Captions changed. Save edits as a new track.')
 const parsed=JSON.parse(data)
 need(parsed.audioHash===spec.audioHash,'Captions belong to another recording')
 return validateCues(parsed.cues,duration)
}
export function ass(cues,w,h){
 const portrait=h>w
 const margin=Math.round(w*(portrait?.13:.08)), bottom=Math.round(h*(portrait?.22:.10))
 const font=Math.round(Math.min(w,h)*(portrait?.056:.052))
 const tc=v=>{
  const n=Math.round(v*100)
  return Math.floor(n/360000)+':'+String(Math.floor(n/6000)%60).padStart(2,'0')+':'+String(Math.floor(n/100)%60).padStart(2,'0')+'.'+String(n%100).padStart(2,'0')
 }
 return ['[Script Info]','ScriptType: v4.00+','PlayResX: '+w,'PlayResY: '+h,'WrapStyle: 0','ScaledBorderAndShadow: yes','[V4+ Styles]',
 'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
 'Style: Main,Kalam,'+font+',&H00E7F5FF,&H0069CCFF,&H001E1009,&H50000000,-1,0,0,0,100,100,0,0,1,'+(font*.075).toFixed(2)+',1,2,'+margin+','+margin+','+bottom+',1',
 '[Events]','Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
 ...cues.map(c=>'Dialogue: 0,'+tc(c.start)+','+tc(c.end)+',Main,,0,0,0,,'+c.text),''].join('\n')
}
export function setStatus(id,data){
 const file=base(id)+'.status.json',tmp=file+'.'+randomUUID()
 fs.writeFileSync(tmp,JSON.stringify({captionId:id,...data}),{flag:'wx',mode:0o600})
 fs.renameSync(tmp,file)
}
export function captionStatus(id,offset=0){
 const f=base(id)+'.status.json'
 need(fs.existsSync(f)&&fs.lstatSync(f).isFile(),'Unknown caption ID')
 const status=JSON.parse(fs.readFileSync(f,'utf8'))
 if(status.state==='running'){
  try{process.kill(status.pid,0)}catch(e){if(e.code==='ESRCH')return {...status,state:'interrupted'}}
 }
 if(status.state==='done'){
  const cues=loadCaptions(status,800)
  return {...status,cues:cues.slice(offset,offset+50),more:offset+50<cues.length}
 }
 return status
}
export function launchASR(request){
 const id=randomUUID()
 return new Promise((resolve,reject)=>{
  const p=spawn(process.execPath,[path.join(root,'src/asr-worker.js'),id,JSON.stringify(request)],{stdio:['pipe','ignore','ignore'],windowsHide:true,detached:true})
  p.once('error',reject)
  p.once('spawn',()=>{
   const status={state:'running',pid:p.pid}
   try{setStatus(id,status);p.stdin.end('go');p.unref();resolve({captionId:id,...status})}
   catch(e){p.stdin.end();reject(e)}
  })
 })
}
