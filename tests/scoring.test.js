import {test} from 'node:test'
import assert from 'node:assert/strict'
import {canonical, evaluate, award} from '../scoring.js'

import questions from '../questions.json' with {type:'json'}
const fridge=questions[0].id

test('typing, translations, meaningful variants and emoji',()=>{
  for(const [a,b] of [['Milk!','susu'],['ice cream','Icecream'],['telor','telur'],['bannana','pisang'],['Indomei','indomie'],['choclate','cokelat'],['🍓','🍓']]){
    assert.ok(canonical(a));assert.equal(canonical(a),canonical(b))
  }
  assert.notEqual(canonical('susu coklat'),canonical('milk'))
  assert.notEqual(canonical('cat'),canonical('car'))
  assert.equal(canonical('! ?'), '')
})
test('AI is off by default and alternative spellings match',async()=>{
  const result=await evaluate(fridge,['Milk!','susu','Telor','Telur','Cheese',''],{})
  assert.equal(result.mode,'local')
  assert.deepEqual(result.reasons,['match','match','match','match','unique','timeout'])
})
test('semantic equivalence cannot split obvious duplicates or override timeouts',async()=>{
  let calls=0
  const ai=async()=>{calls++;return [1,2,2,-1,5]}
  const result=await evaluate(fridge,['Milk!','susu','dairy milk','motorcycle',''],{ai})
  assert.equal(calls,1)
  assert.deepEqual(result.reasons,['match','match','match','invalid','timeout'])
  assert.equal(result.mode,'ai')
  for(const bad of [async()=>[0],async()=>{throw Error('unavailable')}]){
    const fallback=await evaluate(fridge, ['keju','mentega'],{ai:bad})
    assert.equal(fallback.mode,'fallback')
    assert.deepEqual(fallback.reasons,['unique','unique'])
  }
})
test('three consecutive unique answers and a single unique bonus can stack',()=>{
  const players=[{score:200,streak:2},{score:0,streak:1},{score:0,streak:0}]
  award(players,['unique','match','match'])
  assert.deepEqual(players.map(p=>p.score),[400,0,0])
  assert.deepEqual(players.map(p=>p.streak),[3,0,0])
})
import {semanticJudge} from '../scoring.js'
test('private judge only sends the question and one guess, limits traffic and validates output',async()=>{
  const env={OPENAI_API_KEY:'test',OPENAI_MODEL:'test'}
  assert.equal(semanticJudge(env),null)
  let calls=0
  const ai=semanticJudge({...env,ENABLE_AI:'true'},async (url,opt)=>{
    calls++
    const body=JSON.parse(opt.body)
    assert.equal(body.store,false)
    assert.equal(body.max_output_tokens,96)
    assert.deepEqual(JSON.parse(body.input),{question:'food',answer:'rice'})
    return Response.json({output:[{type:'message',content:[{type:'output_text',text:calls===1?'{}':'{"valid":true,"term":"nasi"}'}]}]})
  })
  await assert.rejects(ai('food','rice'),/Invalid verdict/)
  for(let i=1;i<30;i++)assert.deepEqual(await ai('food','rice'),{valid:true,term:'nasi'})
  await assert.rejects(ai('food','rice'),/limit/)
  assert.equal(calls,30)
})

test('independent OpenAI wording cannot split identical guesses or their synonyms',async()=>{
  const result=await evaluate(fridge,['buah yuzu','Buah yuzu','yuzu','telur'],{
    verified:['yuzu','buah yuzu','yuzu',null]
  })
  assert.deepEqual(result.reasons,['match','match','match','unique'])
  assert.deepEqual(result.frequency,[3,3,3,1])
})
