import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js'
import {fileURLToPath} from 'node:url'
import fs from 'node:fs'
const client=new Client({name:'roohframe-local',version:'4.1.0'})
await client.connect(new StdioClientTransport({command:process.execPath,args:[fileURLToPath(new URL('./server.js',import.meta.url))],env:{...process.env}}))
try{
 const arg=process.argv[3]
 const args=!arg?{}:arg.startsWith('@')?JSON.parse(fs.readFileSync(arg.slice(1),'utf8')):JSON.parse(arg)
 const result=await client.callTool({name:process.argv[2]||'flow_profiles',arguments:args},undefined,{timeout:180000})
 console.log(result.content[0].text)
 if(result.isError)process.exitCode=1
}finally{await client.close()}
