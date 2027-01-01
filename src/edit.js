import {Store} from './core.js'
import {finish,finishSpec} from './studio.js'
let go=''
for await(const chunk of process.stdin)go+=chunk
if(go==='go'){
 const store=new Store()
 const req=finishSpec.parse(JSON.parse(process.argv[3]))
 try{await finish(store.get(req.id),req,process.argv[2])}
 finally{store.db.close()}
}
