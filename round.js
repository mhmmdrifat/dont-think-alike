// Keep the original answer for the reveal. Canonical keys are for comparison only.
export const normalize = s => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}\p{Extended_Pictographic}]/gu,'').replace(/\ufe0f/g,'')

// Restricted Damerau-Levenshtein distance counts an adjacent swap as one edit.
// Only use it for a suggestion. A player must submit an accepted spelling.
function distance(a,b){
  let previous,row=Array.from({length:b.length+1},(_,j)=>j)
  for(let i=1;i<=a.length;i++){
    const next=[i]
    for(let j=1;j<=b.length;j++){
      let cost=Math.min(next[j-1]+1,row[j]+1,row[j-1]+Number(a[i-1]!==b[j-1]))
      if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])cost=Math.min(cost,previous[j-2]+1)
      next.push(cost)
    }
    previous=row
    row=next
  }
  return row[b.length]
}

export function checkGuess(prompt,text,hasJudge=false){
  const raw=normalize(text)
  if(!prompt||!raw)return {error:'retry'}
  if(prompt.terms.has(raw))return null
  if(raw.length<2||/^(.)\1{3,}$/.test(raw))return {error:'retry'}
  if(raw.length>=4&&/^[a-z]+$/.test(raw)){
    let best=raw.length>=7?2:1,choice,ambiguous=false
    for(const [word,key] of prompt.terms){
      if(word.length<4||Math.abs(raw.length-word.length)>best)continue
      const cost=distance(raw,word)
      if(cost>best)continue
      if(!choice||cost<best){
        best=cost
        choice={key,word}
        ambiguous=false
      }else if(key!==choice.key)ambiguous=true
    }
    if(choice&&!ambiguous)return {error:'suggest',suggestion:prompt.spelling.get(choice.word)}
  }
  return hasJudge&&!prompt.closed?null:{error:'retry'}
}

// Keep existing matches when the judge supplies different aliases.
export function mergeAliases(keys,aliases){
  const groups=new Map()
  for(const [i,alias] of aliases.entries()){
    if(!alias||!keys[i])continue
    const group=new Set([...(groups.get(keys[i])??[keys[i]]),...(groups.get(alias)??[alias])])
    for(const key of group)groups.set(key,group)
  }
  keys.forEach((key,i)=>{if(groups.has(key))keys[i]=groups.get(key).values().next().value})
}

export function resolveScores(keys,answers,labels,links,status,label){
  const matches=keys.map(()=>null),frequency=keys.map(()=>0)
  const reasons=keys.map((key,i)=>{
    if(status[i]!=='valid')return status[i]
    const peers=keys.map((other,j)=>status[j]==='valid'&&(
      other===key || (labels&&labels[i]>=0&&labels[i]===labels[j]) || links.get(key)?.has(other)
    ))
    frequency[i]=peers.filter(Boolean).length
    const same=peers.findIndex((peer,j)=>j!==i&&peer)
    if(same<0)return 'unique'
    if(keys[same]!==key)matches[i]='AI'
    else if(keys.some((k,j)=>k===key&&normalize(answers[i])!==normalize(answers[j])))matches[i]=label(key)??null
    return 'match'
  })
  return {reasons,matches,frequency}
}

export function award(players,reasons){
  const only=reasons.filter(reason=>reason==='unique').length===1
  players.forEach((p,i)=>{
    p.reason=reasons[i]
    p.streak=p.reason==='unique'?p.streak+1:0
    p.solo=only&&p.streak>0
    p.bonus=p.streak===3
    p.points=(p.streak?100:0)+(p.solo?50:0)+(p.bonus?50:0)
    p.score+=p.points
  })
}
