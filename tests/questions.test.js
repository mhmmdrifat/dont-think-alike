import test from 'node:test'
import assert from 'node:assert/strict'
import questions from '../questions.json' with {type:'json'}
test('100 paired prompts with ten questions per category',()=>{
  assert.equal(questions.length,100)
  for(const lang of ['id','en']){
    assert.equal(new Set(questions.map(q=>q[lang].trim().toLowerCase())).size,100)
    assert.ok(questions.every(q=>q[lang].trim().length>5))
  }
  assert.deepEqual(Object.values(Object.groupBy(questions,q=>q.category)).map(x=>x.length),Array(10).fill(10))
})
test('every local scenario carries short Indonesian spelling examples',()=>{
  for(const q of questions){
    assert.ok(q.examples.length>=5)
    assert.equal(new Set(q.examples.map(x=>x.toLowerCase())).size,q.examples.length)
    assert.ok(q.examples.every(x=>x.trim() && x.length<=48))
  }
  assert.ok(questions.some(q=>q.id.includes('keluar rumah')&&q.examples.includes('HP')))
})
