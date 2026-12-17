// The same validation, grouping and scoring as rooms, with one private turn at a time.
import {normalize,checkGuess,mergeAliases,resolveScores,award} from './round.js'

export function startPass(cards,roster,lang,topic){
  const players=roster.map(({name,avatar})=>({name,avatar,score:0,streak:0}))
  let card,seat,attempts
  const game={players,lang,topic,code:lang==='id'?'1 HP':'1 PHONE',phase:'setup',round:0}

  function next(){
    if(!['setup','reveal'].includes(game.phase))return
    if(game.round===5){game.phase='final';return}
    const q=cards[game.round++]
    card={...q,terms:new Map(),spelling:new Map(),labels:new Map()}
    for(const [raw,key,word,label] of q.words){
      card.terms.set(raw,key)
      card.spelling.set(raw,word)
      if(label)card.labels.set(key,label)
    }
    for(const p of players)Object.assign(p,{answer:'',locked:false,key:'',alias:null})
    seat=0
    Object.assign(game,{question:q[lang],phase:'pass',mode:'local'})
  }

  function ready(now=Date.now()){
    if(game.phase!=='pass')return
    attempts=0
    Object.assign(game,{phase:'ask',turn:game.round+'-'+seat,now,deadline:now+10000})
  }

  function finish(answer='',key='',alias=null){
    const p=players[seat]
    Object.assign(p,{answer,key,alias,locked:true})
    if(alias)game.mode='ai'
    game.phase=++seat===players.length?'ready':'pass'
  }

  function expire(now=Date.now()){
    if(game.phase==='ask'&&now>=game.deadline)finish()
  }

  async function submit(text,judge){
    if(game.phase!=='ask')return
    if(Date.now()>=game.deadline){expire();return}
    const answer=text.trim()
    const feedback=checkGuess(card,answer,!!judge)
    if(feedback)return feedback
    const key=card.terms.get(normalize(answer))
    if(key){finish(answer,key);return}
    if(++attempts>2)return {error:'unavailable'}
    // A pre-deadline check may finish after time expires. No other turn can
    // begin before the check resolves, and the original deadline never moves.
    game.phase='checking'
    let result
    try{result=await judge({question:game.question,text:answer,seat})}
    catch{result={error:'unavailable'}}
    game.phase='ask'
    if(result?.key){finish(answer,result.key,result.alias);return}
    expire()
    return result??{error:'unavailable'}
  }

  function reveal(){
    if(game.phase!=='ready')return
    const keys=players.map(p=>p.key)
    if(topic!=='geography')mergeAliases(keys,players.map(p=>p.alias))
    const status=keys.map(k=>k?'valid':'timeout')
    const {matches,frequency,reasons}=resolveScores(keys,players.map(p=>p.answer),null,new Map(),status,k=>card.labels.get(k))
    award(players,reasons)
    players.forEach((p,i)=>Object.assign(p,{matchedAs:matches[i],frequency:frequency[i]}))
    const used=new Set(players.map(p=>p.key))
    game.examples=lang==='id'?card.examples.filter(a=>!used.has(card.terms.get(normalize(a)))).slice(0,3):[]
    game.phase='reveal'
  }

  next()
  return {game,next,ready,submit,expire,reveal,current:()=>players[seat],seat:()=>seat}
}
