import {db} from './link.js'
import {randomUUID} from 'node:crypto'
import {home,need} from './core.js'
import fs from 'node:fs'
import path from 'node:path'

const allow=JSON.parse(fs.readFileSync(path.join(home,'native.json'),'utf8')).allowed_origins
const origin=allow.find(x=>x===process.argv[2]||x.slice(0,-1)===process.argv[2])
need(origin,'Unregistered extension')
const account=JSON.parse(fs.readFileSync(path.join(home,'profiles.json'),'utf8'))[new URL(origin).hostname]
need(['pro1','pro2'].includes(account),'Missing profile binding')
const owner=randomUUID()
let stream=Buffer.alloc(0),active=null
function send(data){
 const payload=Buffer.from(JSON.stringify(data)),hdr=Buffer.alloc(4)
 hdr.writeUInt32LE(payload.length)
 process.stdout.write(Buffer.concat([hdr,payload]))
}
function receive(msg){
 if(msg.hello){send({hello:account});return}
 if(!active||msg.id!==active.id)return
 const result=JSON.stringify(msg)
 db.prepare('UPDATE rpc SET result=?,args=NULL WHERE id=? AND owner=?').run(result,active.id,owner)
 active=null
}
function poll(){
 const t=Date.now()
 db.prepare('INSERT INTO peer VALUES(?,?,?) ON CONFLICT(a) DO UPDATE SET owner=excluded.owner,t=excluded.t WHERE peer.owner=excluded.owner OR peer.t<excluded.t-6000').run(account,owner,t)
 if(db.prepare('SELECT owner FROM peer WHERE a=?').get(account)?.owner!==owner)return
 if(active&&active.expires>t)return
 active=null
 db.prepare('DELETE FROM rpc WHERE expires<?').run(t)
 const row=db.prepare('UPDATE rpc SET owner=? WHERE id=(SELECT id FROM rpc WHERE a=? AND owner IS NULL AND expires>? ORDER BY rowid LIMIT 1) AND owner IS NULL RETURNING *').get(owner,account,t)
 if(!row)return
 active={id:row.id,expires:row.expires}
 const payload=Buffer.from(row.args).toString('base64')
 for(let j=0;j<payload.length;j+=480000)send({id:row.id,expires:row.expires,part:payload.slice(j,j+480000),last:j+480000>=payload.length})
}
process.stdin.on('data',chunk=>{
 stream=Buffer.concat([stream,chunk])
 while(stream.length>=4){
  const n=stream.readUInt32LE()
  need(n<55*1024*1024,'Message too large')
  if(stream.length<4+n)return
  receive(JSON.parse(stream.subarray(4,4+n).toString('utf8')));stream=stream.subarray(4+n)
 }
})
process.stdin.on('end',()=>process.exit(0))
process.on('exit',()=>db.prepare('DELETE FROM peer WHERE owner=?').run(owner))
poll()
setInterval(poll,760)
