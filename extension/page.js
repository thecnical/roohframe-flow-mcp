// Isolated world. Only the worker may inject this finite set of Flow operations.
async function flowPage(req){
 try{
 const {op,shot:s,project}=req
 const wait=async ms=>{await chrome.runtime.sendMessage({pause:ms})}
 function check(v,m){if(!v)throw Error(m);return v}
 const onscreen=e=>!!e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden'
 const all=(q,base=document)=>[...base.querySelectorAll(q)].filter(onscreen)
 const words=x=>(x||'').replace(/\s+/g,' ').trim()
 const title=e=>words(e.getAttribute('aria-label')||e.getAttribute('title')||e.innerText||e.textContent).replace(/^(?:image|videocam|crop_free|chrome_extension|crop_16_9|crop_9_16|add_2|add|movie|auto_awesome)\s+/i,'')
 const controls='button,[role=button],[role=menuitem],[role=option],[role=tab],[role=radio],a'
 const find=(re,base=document)=>{const els=all(controls,base).filter(e=>re.test(title(e)));return els.length===1?els[0]:null}
 const until=async(fn,msg,ms=14000)=>{
  const end=Date.now()+ms
  do{let val=fn();if(val)return val;await wait(350)}while(Date.now()<end)
  throw Error(msg)
 }
 const tap=async(re,base=document)=>{const el=await until(()=>find(re,base),'Missing or ambiguous '+re,5200);check(!el.disabled,'Disabled control '+re);el.click();await wait(385);return el}
 const here=()=>location.origin+location.pathname.replace(/\/$/,'')
 const clean=()=>check(!document.querySelector('iframe[src*="recaptcha"][title*="challenge"]')&&!/verify you are human|suspicious activity|unusual traffic|sign in to continue|insufficient credits/i.test(document.body.innerText),'Google requires attention')
 const editor=()=>all('textarea,[contenteditable="true"]').find(e=>/what do you want|describe|create|prompt/i.test([e.ariaLabel,e.placeholder,e.getAttribute('data-placeholder')].join(' ')))||all('[contenteditable=true],textarea').at(-1)
 const box=()=>editor()?.closest('flow-prompt-box')||editor()
 const nodes=()=>!box()?[]:all('*',box()).map(e=>e.tagName+' '+e.className).filter(t=>/ingredient|thumbnail|asset|reference|attached|chip|media|^IMG/i.test(t)).map(t=>t.slice(0,52)).slice(0,18)
 const refs=()=>all('img',box()).filter(e=>e.complete&&e.naturalWidth>0).length
 const trigger=()=>find(/^settings trigger$/i)||find(/^(?:Veo|Nano Banana|Omni|Video .+720p)/i)
 const generate=()=>find(/^start generation$|^generate( video)?$/i)
 const model=()=>find(/^select model family$/i)||find(/^Veo 3\.1/i)
 const panel=()=>model()?.closest('[role="dialog"],.cdk-overlay-pane,[role="menu"]')||document
 const selected=el=>!!el&&(el.getAttribute('aria-checked')==='true'||el.getAttribute('aria-pressed')==='true'||el.getAttribute('aria-selected')==='true'||el.closest('mat-button-toggle')?.classList.contains('mat-button-toggle-checked')||el.checked)
 const choose=async re=>{let e=await until(()=>find(re),'No selection '+re,5000);if(!selected(e))await tap(re)}
 const confirm=()=>{
  check(here()===project,'Project changed')
  clean()
  const pane=panel()
  const actual=words(model()?.textContent).replace(/[^\w.]/g,'').toLowerCase()
  check(actual.includes(s.model.replace(/[^\w.]/g,'').toLowerCase()),'Model unconfirmed')
  for(const re of [/^video$/i,new RegExp('^'+s.aspect+'$'),/^x1$/i,s.mode==='frames'?/^frames$/i:/^ingredients$/i])
   check(selected(find(re)), 'Cannot verify '+re)
  const t=words(trigger()?.textContent+' '+pane.innerText)
  const durationButton=find(new RegExp('^'+s.seconds+'\\s*(?:s|sec|seconds)$','i'))
  const durations=new Set([...t.matchAll(/(?:^|\D)(\d+)\s*(?:s|sec|seconds)\b/gi)].map(m=>Number(m[1])))
  check(selected(durationButton)||(durations.size===1&&durations.has(s.seconds)),'Duration unconfirmed')
  const prices=[...pane.innerText.matchAll(/(?:generating will use|generation costs?)\s*([\d]+)\s+credits?\b/gi)]
  check(prices.length===1,'Missing single live credit quote')
  return Number(prices[0][1])
 }
 const open=async()=>{if(!model()){const el=await until(trigger,'No Flow settings trigger');el.click();await until(model,'No model chooser')}}
 const close=async()=>{if(model()){trigger().click();await wait(450)}check(!model(),'Settings did not close')}
 check(location.origin==='https://flow.google.com','Flow only');clean()
 if(op==='inspect'){
  return {feedback:document.body.innerText.split('\n').filter(x=>/couldn.t generate|violates|try again later|failed|policy|refunded|failed generation|unusual activity|unable to generate|not charged|something went wrong|check your prompt|credits were|generation issue|restricted|couldn.t complete|not allowed|rejected|temporarily|overloaded|high demand|request failed|problem generating|not supported/i.test(x)&&x.length<430&&!x.includes('@')).map(x=>x.slice(0,210)).slice(0,4),tiles:all('flow-grid-tile-container').map(x=>x.querySelector('flow-image-tile')?'image':x.querySelector('flow-video-tile')?'video':x.querySelector('flow-error-tile')?'error':'other').slice(0,5),nodes:nodes(),refs:box()?refs():0,editor:!!editor(),items:all(controls).map(e=>({t:title(e).slice(0,64),text:words(e.innerText).slice(0,40),on:!!selected(e)})).filter(v=>/project|settings trigger|video|image|veo|generate|generation|download|settings|media|ingredients|frames|agent|projects|^[x×]\d|:16|16:|new|upload|credit|^add|quality|duration|model family|720p|length|generate|portrait|landscape|^close|^save|retry|^8s/i.test(v.t+' '+v.text)).slice(-42),status:document.body.innerText.match(/[\d]+%|generating will use\s*[\d]+\s*credits|[\d]+ credits|generation failed|try again later|failed to generate|unable to generate/ig),videos:all('video').map(e=>({src:e.currentSrc?new URL(e.currentSrc).hostname:null,duration:e.duration,ready:e.readyState,width:e.videoWidth})),images:all('img').length,fields:all('input[type=file]').length,editTag:editor()?.tagName,chars:(editor()?.value||editor()?.innerText||'').length,assetNames:all('img').map(e=>(e.alt||'').slice(0,24)),composer:words(trigger()?.textContent).slice(0,90)}
 }
 if(op==='check'){
  const avatar=await until(()=>find(/^Google Account:|^Account details$/i),'No signed-in workspace')
  const marker=title(avatar).toLowerCase()
  if(!find(/close account panel/i))avatar.click()
  const t=await until(()=>{const t=document.body.innerText;return /[\d,]+\s+Google Flow credits/i.test(t)&&t},'Could not read credit panel')
  const reset=t.match(/Resets (?:on )?([^\n]+)/i)?.[1]?.trim()||''
  const matches=[...t.matchAll(/([\d,]+)\s+Google Flow credits/gi)]
  check(matches.length===1,'Ambiguous balance')
  const credits=Number(matches[0][1].replaceAll(',',''))
  const expected=words(req.label).toLowerCase()
  const shown=marker.replace(/^google account:\s*/i,'').split(/\s*[(<]|\s+[\w.+-]+@/)[0].trim()
  const panelNames=t.split('\n').map(x=>words(x).toLowerCase())
  check(expected&&(/^google account:/i.test(marker)?shown===expected:panelNames.some((x,i)=>x===expected&&panelNames.slice(i+1,i+3).some(y=>y.includes('@')))),'Signed-in account label mismatch')
  const pro=/\bPRO\b/.test(t)
  find(/close account panel/i)?.click()
  return {workspace:true,credits,pro,reset,watermarkRequired:/watermarking is required/i.test(t)}
 }
 if(op==='new'){
  await wait(420)
  const create=/^(?:add(?:_2)?\s*)?New project$/i
  const projects=/^(?:grid_view\s+)?Projects$/i
  await until(()=>find(create)||find(projects),'No project navigation',20000)
  if(!find(create))await tap(projects)
  await tap(/^(?:add(?:_2)?\s*)?New project$/i)
  return true
 }
 if(op==='ready'){
  await until(()=>editor()&&trigger(),'No project composer',34500)
  check(!all('video,[aria-label="Generated video thumbnail"],[alt="Generated video thumbnail"]').length,'Expected new empty project')
  return here()
 }
 if(op==='prepare'){
  check(here()===project,'Expected prepared project')
  await open();await choose(/^Video$/i)
  await choose(s.mode==='frames'?/^Frames$/i:/^Ingredients$/i)
  await choose(new RegExp('^'+s.aspect+'$'))
  const m=model()
  if(!words(m?.textContent).replace(/[^\w.]/g,'').toLowerCase().includes(s.model.replace(/[^\w.]/g,'').toLowerCase())){
   check(m,'Missing video model').click()
   await tap(new RegExp('^'+s.model.replace('3.1','3\\.1').replaceAll(' ','[\\s–-]*')+'$','i'))
   await open()
  }
  await choose(/^x1$/i)
  const sec=find(new RegExp('^'+s.seconds+'\\s*(?:s|sec|seconds)$','i'))
  if(sec&&!selected(sec)){sec.click();await wait(400)}
  const initial=confirm();await close()
  const edit=check(editor(),'Missing prompt field')
  edit.focus()
  if(edit instanceof HTMLTextAreaElement){
   Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(edit,s.prompt)
   edit.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText',data:s.prompt}))
  }else{
   const range=new Range();range.selectNodeContents(edit)
   const sel=getSelection();sel.removeAllRanges();sel.addRange(range)
   document.execCommand('insertText',false,s.prompt)
  }
  await wait(500)
  check(words(edit.value||edit.innerText).includes(words(s.prompt)),'Prompt did not persist')
  for(const [i,img] of req.images.entries()){
   const bytes=Uint8Array.from(atob(img.data),c=>c.charCodeAt(0))
   const file=new File([bytes],img.name,{type:img.mimeType})
   const dt=new DataTransfer();dt.items.add(file)
   const slot=s.mode==='frames'?check(find(i?/end frame/i:/start frame/i),'Missing frame slot'):edit
   const existing=()=>all('flow-image-tile').filter(el=>[...el.querySelectorAll(controls)].some(e=>title(e)===img.name))

   if(req.existingOnly)await until(()=>existing().length===1,'No uploaded reference after reload',8000)
   if(!existing().length){
   for(const type of ['dragenter','dragover','drop'])slot.dispatchEvent(new DragEvent(type,{bubbles:true,cancelable:true,dataTransfer:dt}))
   await wait(1150)
   const crop=find(/crop and save|save crop/i);if(crop)crop.click()
   await until(()=>existing().length===1||refs()>i,'Reference unavailable or upload consent needed',23000)
   await wait(1500)
   }
   if(s.mode==='ingredients'&&refs()<=i){
     await until(()=>existing().length===1,'No unique upload matched this filename',15000)
     await tap(/ingredients to the prompt box/i)
     const entry=await until(()=>{const found=all(controls).filter(x=>title(x)===img.name+' Image');return found.length===1&&found[0]},'Missing uploaded reference in assets')
     entry.click();await wait(1450)
     if(find(/ingredients to the prompt box/i)?.innerText.trim()==='close')await tap(/ingredients to the prompt box/i)
     await wait(500)
   }
  }
  await open();const cost=confirm();await close()
  check(cost===initial&&generate()&&!generate().disabled,'Changed cost or disabled generation')
  if(req.images.length)await until(()=>refs()===req.images.length,'No reference in composer. '+JSON.stringify(nodes()).slice(0,116),10000)
  return cost
 }
 if(op==='submit'){
  const ed=check(editor(),'Composer missing')
  check(words(ed.value||ed.innerText)===words(s.prompt),'Prompt changed')
  await open();const cost=confirm();await close()
  check(cost===req.cost&&Date.now()<req.expires-500,'Cost changed or reservation timed out')
  check(!selected(find(/^Flow Agent$/i)),'Turn off Agent mode')
  check(here()===project,'Project changed')
  check(refs()===req.count,'Lost reference')
  clean();check(words(ed.value||ed.innerText)===words(s.prompt),'Prompt changed during confirmation')
  const go=check(generate(),'Missing Generate');check(!go.disabled,'Generate disabled')
  go.click()
  return true
 }
 if(op==='result'){
  check(here()===project||here().startsWith(project+'/edit/'),'Wrong asset project')
  const issue=document.body.innerText.split('\n').find(x=>/generation failed|couldn.t generate|failed to generate|violates|try again later/i.test(x))
  if(issue)throw Error('Flow issue. '+issue.replace(/https?:\/\/\S+/g,'[link]').slice(0,116))
  let v=all('video').filter(e=>e.currentSrc&&(e.duration>0||here().includes('/edit/')))
  const thumbs=all('img[alt="Generated video thumbnail"],[aria-label="Generated video thumbnail"]')
  check(thumbs.length<=1,'More than one generated video')
  if(!v.length&&thumbs.length===1&&!here().includes('/edit/')){thumbs[0].click();return null}
  if(v.length!==1)return null
  const src=v[0].currentSrc
  if(src.startsWith(location.origin+'/')||src.startsWith('blob:'+location.origin+'/')||new URL(src).protocol==='https:'&&/(^|\.)googleusercontent\.com$|^flow-content\.google$|^storage\.googleapis\.com$|^labs\.google$/.test(new URL(src).hostname)){
   const r=await fetch(src,{redirect:'error'}).catch(()=>null);if(!r?.ok)return {src}
   const b=await r.blob();check(b.size<36000000&&(b.type.startsWith('video/')||b.type==='application/octet-stream'),'Original is not a supported video')
   const fr=new FileReader();return await new Promise((done,fail)=>{fr.onload=()=>done({data:fr.result.split(',')[1]});fr.onerror=fail;fr.readAsDataURL(b)})
  }
  return {src}
 }
 throw Error('Unexpected operation')
 }catch(e){return {flowError:String(e.message).slice(0,160)}}
}
