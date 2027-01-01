// Accept only the single project format supported by the installed extension.
export const projectURL=s=>/^https:\/\/flow\.google\.com\/project\/[\w-]+$/.test(s)
export function balance(text){
 const hits=[...text.matchAll(/([\d][\d,]*)\s+(?:Google Flow|AI)\s+credits?\b/gi)]
 const reset=text.match(/\bResets\s+(?:on\s+)?((?:\d{1,2} [a-z]{3,9}|[a-z]{3,9} \d{1,2}) at \d{1,2}:\d\d(?:\s*[ap]m)?)/i)
 return {credits:hits.length===1?Number(hits[0][1].replaceAll(',','')):null,reset:reset?.[1]||null,pro:/\bPRO\b/.test(text),watermarkRequired:/watermarking is required/i.test(text)}
}
export function quote(text){
 const numbers=new Set()
 for(const line of text.split(/\n/)){
  if(/balance|left|remaining|resets|buy|upgrade|per second|\/s\b|[–—-]\s*\d|[.]\d+\s+credits/i.test(line))continue
  for(const m of line.matchAll(/(?:^|\s|\()(\d{1,4})\s*(?:AI\s+|Google Flow\s+)?credits?\b/gi))numbers.add(Number(m[1]))
 }
 return numbers.size===1?[...numbers][0]:null
}

