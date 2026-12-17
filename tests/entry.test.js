import {test} from 'node:test'
import assert from 'node:assert/strict'
import {checkEntry} from '../entry.js'
import {answerKey,decks,prompts} from '../catalog.js'
import additions from '../daily-aliases.json' with {type:'json'}

test('all prompt words, bilingual spellings and suggested corrections are submit-ready',()=>{
  for(const [text,prompt] of prompts){
    for(const spelling of prompt.spelling.values()){
      assert.ok(spelling.length<=48)
      assert.equal(checkEntry(text,spelling),null,text+' '+spelling)
      assert.ok(prompt.accepted.has(answerKey(text,spelling)))
    }
  }
  for(const [question,groups] of Object.entries(additions)){
    assert.ok(prompts.has(question))
    for(const group of groups){
      for(const word of group)assert.equal(answerKey(question,word),answerKey(question,group[0]),word)
    }
  }
})

test('private advice is scoped to the question and can be edited',()=>{
  const capital=decks.get('geography').find(q=>q.examples.includes('Tokyo'))
  assert.deepEqual(checkEntry(capital.id,'Tokoy'),{error:'suggest',suggestion:'Tokyo'})
  assert.deepEqual(checkEntry(capital.id,'Taipeii'),{error:'suggest',suggestion:'Taipei'})
  assert.equal(checkEntry(capital.id,'KL'),null)
  assert.equal(checkEntry(capital.id,'a').error,'retry')
  const vowel=decks.get('trivia').find(q=>q.examples.includes('A'))
  assert.equal(checkEntry(vowel.id,'a'),null)
  assert.equal(checkEntry(vowel.en,'Tokyo',true).error,'retry')
  const leaving=decks.get('daily')[10]
  assert.equal(checkEntry(leaving.id,'dompettt').suggestion,'dompet')
  assert.equal(checkEntry(leaving.id,'handphoen').suggestion,'handphone')
  assert.equal(checkEntry(leaving.id,'HP'),null)
  assert.equal(checkEntry(leaving.id,'Tokyo').error,'retry')
})
