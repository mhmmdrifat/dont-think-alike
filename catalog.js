import daily from './questions.json' with {type:'json'}
import topics from './topics.json' with {type:'json'}
import extra from './answer-bank.json' with {type:'json'}
import additions from './daily-aliases.json' with {type:'json'}
import {canonical,normalize,spellingKey,groups} from './indonesian.js'

export const decks=new Map([['daily',daily],...['trivia','geography','kpop'].map(name=>[name,topics.filter(q=>q.topic===name)])])
export const prompts=new Map()
for(const q of [...daily,...topics]){
  // Aliases belong to this prompt. An abbreviation can mean different things in other contexts.
  const terms=new Map(),spelling=new Map()
  function add(word,key){
    const raw=normalize(word)
    terms.set(raw,key)
    spelling.set(raw,word)
  }
  for(const word of [...q.examples,...(q.extra??extra[q.id])])add(word,canonical(word))
  for(const [word,...aliases] of q.aliases??additions[q.id]??[]){
    const key=terms.get(normalize(word))??canonical(word)
    for(const alias of [word,...aliases])add(alias,key)
  }
  const accepted=new Set(terms.values())
  // Include the declared spellings of relevant aliases, never the whole glossary.
  for(const group of groups){
    const key=normalize(group[0])
    if(accepted.has(key))for(const word of group)if(!terms.has(normalize(word)))add(word,key)
  }
  const item={en:q.en,topic:q.topic??'daily',closed:!!q.closed,terms,accepted,spelling}
  prompts.set(q.id,item)
  prompts.set(q.en,item)
}

export function answerKey(prompt,answer){
  const question=prompts.get(prompt)
  const raw=normalize(answer)
  if(question?.terms.has(raw))return question.terms.get(raw)
  const key=canonical(answer)
  if(!question||question.accepted.has(key))return key
  const corrected=spellingKey(raw,question.terms)
  return corrected===raw?key:corrected
}
