import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js'
import {fileURLToPath} from 'node:url'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
const client=new Client({name:'roohframe-check',version:'1.0.0'})
await client.connect(new StdioClientTransport({command:process.execPath,args:[fileURLToPath(new URL('./server.js',import.meta.url))],env:{...process.env}}))
try{
 const {tools}=await client.listTools()
 console.log(tools.map(t=>t.name).join(', '))
 assert.equal(tools.length,33)
 assert(tools.find(t=>t.name==='flow_run').inputSchema.required.includes('planId'))
 const call=async(name,args={})=>{
  const res=await client.callTool({name,arguments:args})
  assert(!res.isError,res.content[0].text)
  return JSON.parse(res.content[0].text)
 }
 const health=await call('flow_health')
 console.log(health)
 const p=await call('flow_profiles')
 if(!p.chrome)console.warn('Chrome not detected. Live jobs need Google Chrome.')
 console.log('Local profiles:',health.profiles)
 for(const account of ['pro1','pro2']){
  const dry=await call('flow_plan',{key:'local-test',account,maxCredits:10,shots:[{prompt:'Paper bird takes flight'}]})
  assert.equal(dry.clips,1);assert.equal(dry.seconds,8)
 }
 const story=await call('flow_storyboard',{account:'pro1',key:'demo',continuity:'Paper bird at sunrise',maxCredits:0,beats:[{action:'Lift off'}]})
 const linked=await call('flow_storyboard',{account:'pro1',key:'linked',continuity:'Ivory bird',maxCredits:0,beats:[{action:'Open wings'},{action:'Fly away',continuePrevious:true}]})
 assert.deepEqual(linked.review.linkedUploads,[{fromShot:1,toShot:2}])
 const p2=await call('flow_plan',story.request)
 assert.equal(story.review.planId,p2.planId)
 const mismatch=await client.callTool({name:'flow_run',arguments:{...story.request,planId:'0'.repeat(64),approved:true}})
 assert(mismatch.isError&&mismatch.content[0].text.includes('Plan changed'))
 const err=await client.callTool({name:'flow_run',arguments:{key:'never',account:'pro1',maxCredits:10,shots:[{prompt:'Paper bird'}],planId:'0'.repeat(64),approved:false}})
 assert(err.isError)
 for(const c of ['ffprobe','ffmpeg'])console.log(execFileSync(c,['-version'],{encoding:'utf8',windowsHide:true}).split('\n')[0])
 console.log('MCP stdio and dry runs passed. No live Google requests.')
}finally{await client.close()}

