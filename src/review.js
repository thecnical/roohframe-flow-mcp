import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {randomUUID} from 'node:crypto'
import path from 'node:path'
import {media} from './production.js'
import {need} from './core.js'

const run=promisify(execFile)
const limits={timeout:90000,windowsHide:true,maxBuffer:1024*1024}
export async function review(job,shot=1){
 const item=media(job,shot-1)
 const base=['-v','error','-protocol_whitelist','file','-f','mov','-i',item.file]
 const {stdout}=await run('ffprobe',[...base,'-count_frames','-show_entries','stream=codec_type,codec_name,avg_frame_rate,nb_read_frames,duration,sample_rate,channels','-of','json'],limits)
 const {streams}=JSON.parse(stdout)
 const video=streams.find(s=>s.codec_type==='video')
 const audio=streams.find(s=>s.codec_type==='audio')??null
 const frames=Number(video.nb_read_frames)
 need(Number.isSafeInteger(frames)&&frames>0,'Missing decoded frames')
 const count=Math.min(frames,8)
 const indices=Array.from({length:count},(_,i)=>Math.round(i*(frames-1)/Math.max(1,count-1)))
 const portrait=item.height>item.width
 const cols=Math.min(count,portrait?4:2)
 const rows=Math.ceil(count/cols)
 const file=path.join(path.dirname(item.file),'frames-'+randomUUID()+'.jpg')
 const vf="select='"+indices.map(i=>'eq(n,'+i+')').join('+')+"',scale="+(portrait?'205:-2':'432:-2')+',tile='+cols+'x'+rows+':padding=4:margin=4:color=0x142232'
 await run('ffmpeg',['-nostdin','-n','-xerror','-threads','2',...base,'-map','0:v:0','-an','-vf',vf,'-frames:v','1','-q:v','2',file],limits)
 return {shot,frames,video,audio,file,indices,cols,rows,note:'Zero-based samples in reading order. Check motion and sound in the actual MP4.'}
}
