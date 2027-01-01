import {account,Store} from './core.js'
import {openBrowser,checkPage} from './background.js'
import {randomUUID} from 'node:crypto'
import {status} from './link.js'
const db=new Store()
for(const a of account.options){
 const id=randomUUID()
 if(!status(a).connected){console.log(a,'Offline. Extension path',status(a).extensionFolder);continue}
 let b
 try{db.lock(a,id);b=await openBrowser(a);const data=await checkPage(b.p)
 console.log(a,JSON.stringify(data))}
 catch(e){console.log(a,e.message.split('\n')[0])}
 finally{await b?.close();db.unlock(a,id)}
}
