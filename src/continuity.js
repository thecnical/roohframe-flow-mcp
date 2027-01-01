import fs from 'node:fs'
import path from 'node:path'
import {execFileSync} from 'node:child_process'
import {digest,need,input,readImage} from './core.js'
import {media} from './production.js'

export function linkShot(job,index){
 const current=job.shots[index]
 if(!current.continuePrevious)return current
 const source=media(job,index-1)
 const previous=job.shots[index-1]
 need(previous.clipHash,'Previous MP4 changed. Stop before sharing a new frame.')
 const frame=execFileSync('ffmpeg',['-nostdin','-v','error','-threads','2','-sseof','-0.6','-i',source.file,'-map','0:v:0','-vf','reverse','-frames:v','1','-threads','2','-c:v','png','-f','image2pipe','-'],{windowsHide:true,maxBuffer:20*1024*1024,timeout:40000})
 const hash=digest(frame)
 const name=job.id+'-'+index+'-'+hash.slice(0,16)+'.png'
 const target=path.join(input,name)
 if(current.link)need(current.link.hash===hash,'Previous boundary frame changed. Review existing project.')
 if(!fs.existsSync(target))fs.writeFileSync(target,frame,{flag:'wx',mode:0o600})
 need(readImage(name).hash===hash,'Generated start frame changed. Do not upload.')
 current.link={name,hash,fromShot:index}
 return {...current,images:[name],hashes:[hash]}
}
