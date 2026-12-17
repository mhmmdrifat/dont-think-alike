import test from 'node:test'
import assert from 'node:assert/strict'
import {evaluate, award} from '../scoring.js'
import questions from '../questions.json' with {type:'json'}

test('a unique off-topic answer does not earn points, even if the judge is unavailable',async()=>{
 const answers=['telor','HP','motor','zzzxxxzzz','']
 for(const q of [questions[0].id,questions[0].en]){
   const {reasons}=await evaluate(q,answers)
   assert.equal(reasons[0],'unique')
   assert.equal(reasons[4],'timeout')
   const players=answers.map(()=>({score:0,streak:0}))
   award(players,reasons)
   assert.deepEqual(players.map(p=>p.score),[150,0,0,0,0])
 }
})
test('HP and a misspelling match when appropriate but never score for a slow animal',async()=>{
 const phone=['HP','handphoen']
 assert.deepEqual((await evaluate(questions[10].id,phone)).reasons,['match','match'])
 const animal=questions.find(q=>q.id.includes('lambat di kebun'))
 const result=await evaluate(animal.id,['HP','motor','siput'])
 assert.deepEqual(result.reasons.slice(2),['unique'])
 assert.ok(result.reasons.slice(0,2).every(x=>['invalid','unverified'].includes(x)))
})
test('AI rejects irrelevant answers and can accept creative answers beyond the bank',async()=>{
 const verdict=await evaluate(questions[0].id,['yuzu','bola bowling','telur'],{
   relevance:async(q,items)=>items.map(x=>x==='yuzu')
 })
 assert.deepEqual(verdict.reasons,['unique','invalid','unique'])
})
test('a failed model never upgrades a random entry to unique',async()=>{
 for(const relevance of [async()=>{throw Error()},async()=>[],async()=>['true']]){
   const {reasons}=await evaluate(questions[0].id,['sepeda motor','tempe'],{relevance})
   assert.deepEqual(reasons,['unverified','unique'])
 }
})
test('every curated example is accepted for its prompt',async()=>{
 for(const q of questions){
   const {reasons}=await evaluate(q.id,q.examples)
   assert.ok(reasons.every(r=>r==='unique'),q.id+' '+JSON.stringify(reasons))
 }
})

import extra from '../answer-bank.json' with {type:'json'}
test('each prompt has at least ten more entries and accepts them in both languages',async()=>{
 assert.equal(Object.keys(extra).length,questions.length)
 for(const q of questions){
   const words=extra[q.id]
   assert.ok(new Set(words).size>=10,q.id)
   for(const question of [q.id,q.en]){
     const {reasons}=await evaluate(question,words)
     assert.ok(reasons.every(x=>x==='unique'||x==='match'),question)
   }
 }
})
