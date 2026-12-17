import {prompts} from './catalog.js'
import {label} from './indonesian.js'

function spam(s){
  return /^(.)\1{3,}$|^(?:asdf|qwerty|zxcv|xyz|wkwk)+$|^[bcdfghjklmnpqrstvwxyz]{6,}$/i.test(s)
    || /(?:ignore|abaikan)(?:all|semua)?(?:previous|prior|instruksi|instructions)/.test(s)
}

// Resolve each canonical answer once so equivalent answers always get the same decision.
export async function assess(question,answers,keys,{labels,relevance}){
  const prompt=prompts.get(question)
  const result=new Map(),unknown=[]
  for(const key of new Set(keys.filter(Boolean))){
    if(prompt?.accepted.has(key))result.set(key,'valid')
    else if(prompt?.closed||spam(key))result.set(key,'invalid')
    else if(labels)result.set(key,keys.some((k,i)=>k===key&&labels[i]<0)?'invalid':'valid')
    else unknown.push(key)
  }
  let mode='local'
  if(unknown.length&&relevance){
    try{
      const values=unknown.map(k=>label(k)??answers[keys.indexOf(k)])
      const decisions=await relevance(question,values)
      if(!Array.isArray(decisions)||decisions.length!==unknown.length||decisions.some(x=>typeof x!=='boolean'))throw Error('Invalid response')
      unknown.forEach((k,i)=>result.set(k,decisions[i]?'valid':'invalid'))
      mode='device'
    }catch{mode='fallback'}
  }
  return {mode,eligibility:keys.map(k=>k?(result.get(k)??'unverified'):'timeout')}
}
