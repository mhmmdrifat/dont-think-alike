import test from 'node:test'
import assert from 'node:assert/strict'
import {decks,answerKey} from '../catalog.js'
import {evaluate,award} from '../scoring.js'

test('all topics have five distinct rounds in both languages and unambiguous aliases',async()=>{
  const prompts=new Set()
  assert.deepEqual([...decks.keys()],['daily','trivia','geography','kpop'])
  for(const [name,questions] of decks){
    assert.ok(questions.length>=10,name)
    for(const q of questions){
      const terms=[...q.examples,...(q.extra??[])]
      assert.ok(q.examples.length>=5&&terms.every(word=>word.trim()&&word.length<=48),q.id)
      for(const text of [q.id,q.en]){
        assert.ok(!prompts.has(text),text)
        prompts.add(text)
        const {reasons}=await evaluate(text,terms)
        assert.ok(reasons.every(x=>x==='unique'),text+' '+terms.filter((_,i)=>reasons[i]!=='unique'))
        for(const group of q.aliases??[]){
          assert.ok(terms.includes(group[0]),text+' '+group[0])
          for(const alias of group.slice(1))assert.equal(answerKey(text,alias),answerKey(text,group[0]),alias)
        }
      }
    }
  }
})
test('same concept collides only inside a fitting prompt',async()=>{
  const planets=decks.get('trivia').find(q=>q.examples.includes('Bumi'))
  const {reasons}=await evaluate(planets.id,['Earth','Bumi','Mars','HP'])
  assert.deepEqual(reasons.slice(0,3),['match','match','unique'])
  assert.ok(['invalid','unverified'].includes(reasons[3]))
})

test('topic typos, translations and stage names match without accepting made-up facts',async()=>{
  const countries=decks.get('geography').find(q=>q.en==='Name a country in Southeast Asia.')
  const bts=decks.get('kpop').find(q=>q.en==='Name a member of BTS.')
  const acceptEverything=async(_,items)=>items.map(()=>true)
  const options={relevance:acceptEverything}
  assert.deepEqual((await evaluate(countries.id,['Singaproe','Singapura','Japan','Malaysia'],options)).reasons,
    ['match','match','invalid','unique'])
  assert.deepEqual((await evaluate(bts.en,['Jungkok','JK','Taehyung','V','Justin Bieber'],options)).reasons,
    ['match','match','match','match','invalid'])
})

test('taipei and Tokyo each earn 100, even if a model would group them',async()=>{
  const q=decks.get('geography').find(q=>q.id==='Sebut satu ibu kota negara di Asia selain Indonesia.')
  const compare=async(_,pairs)=>pairs.map(()=>true)
  compare.relevance=async(_,values)=>values.map(()=>true)
  for(const question of [q.id,q.en]){
    for(const options of [{compare},{ai:async()=>[0,0]},{}]){
      const result=await evaluate(question,['taipei','Tokyo'],options)
      const players=[{score:0,streak:0},{score:0,streak:0}]
      award(players,result.reasons)
      assert.deepEqual(players.map(p=>p.points),[100,100])
      assert.deepEqual(result.matches,[null,null])
    }
    const aliases=await evaluate(question,['Taipei City','taipei','Tokyo','Tokoy','KL','Kuala Lumpur'])
    assert.deepEqual(aliases.reasons,Array(6).fill('match'))
  }
})

test('on open geography questions AI checks relevance only, including unfamiliar names',async()=>{
  const q=decks.get('geography').find(q=>q.en.startsWith('Name an island located'))
  let pairsSeen=0,checked=0
  const compare=async(_,pairs)=>{pairsSeen+=pairs.length;return pairs.map(()=>true)}
  compare.relevance=async(_,items)=>{checked+=items.length;return items.map(x=>x!=='nomatchxyz')}
  const entries=['Bali','Pulau Kecil A','Pulau Kecil B','nomatchxyz']
  for(const options of [{compare},{ai:async()=>[1,1,1,-1]}]){
    const {reasons}=await evaluate(q.id,entries,options)
    assert.deepEqual(reasons,['unique','unique','unique','invalid'])
  }
  assert.ok(checked>=3)
  assert.equal(pairsSeen,0)
})
