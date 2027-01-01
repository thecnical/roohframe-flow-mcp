// Keep an MCP viewer session alive for a bounded preview, without browser automation.
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js'
import {fileURLToPath} from 'node:url'
import {setTimeout as sleep} from 'node:timers/promises'
const client=new Client({name:'roohframe-screening',version:'4.1.0'})
await client.connect(new StdioClientTransport({command:process.execPath,args:[fileURLToPath(new URL('./server.js',import.meta.url))],env:{...process.env}}))
const id=process.argv[2]
async function request(show){
 const res=await client.callTool({name:'flow_dashboard',arguments:{id,show}})
 if(res.isError)throw Error(res.content[0].text)
 return JSON.parse(res.content[0].text)
}
try{
 await request(true)
 console.log('MCP viewer started. Stops in 60 minutes or on Ctrl+C.')
 const deadline=Date.now()+3600000
 let previous=''
 while(Date.now()<deadline){
  await sleep(2500)
  const state=await request(false)
  const info=JSON.stringify({opened:state.opened,requested:state.lastMediaJob===id,playing:state.started===id})
  if(previous!==info){console.log(info);previous=info}
  if(!id||state.started===id){
   break
  }
 }
 await sleep(Math.max(0,deadline-Date.now()))
}finally{await client.close()}
