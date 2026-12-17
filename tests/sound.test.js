import {test} from 'node:test'
import assert from 'node:assert/strict'
import {synthesize,rate,createSound} from '../sound.js'

test('the original cues are distinct, finite and fade to silence with mix headroom',()=>{
  const names='menu tap join round tick3 tick2 tick1 retry suggest lock miss match unique streak solo tie victory'.split(' ')
  const rendered=new Set()
  for(const name of names){
    const samples=synthesize(name)
    assert.equal(samples[0],0,name)
    assert.ok(Math.abs(samples.at(-1))<.0001,name)
    const peak=samples.reduce((high,value)=>Math.max(high,Math.abs(value)),0)
    assert.ok(peak>.05&&peak<.5,name)
    rendered.add(Buffer.from(samples.buffer).toString('base64'))
  }
  assert.equal(rendered.size,names.length)
  assert.ok(synthesize('round').length<=rate*7)
})

test('missing Web Audio support leaves the game playable',()=>{
  const mixer=createSound()
  mixer.unlock()
  mixer.play('round')
  mixer.stop()
})


test('menu loop has eight even bars with a clean seam',()=>{
  const loop=synthesize('menu')
  assert.equal(loop.length,20*rate)
  assert.ok(Math.abs(loop[0]-loop.at(-1))<.0001)
  for(let start=0;start<loop.length;start+=2.5*rate){
    const bar=loop.subarray(start,start+2.5*rate)
    const rms=Math.sqrt(bar.reduce((sum,v)=>sum+v*v,0)/bar.length)
    assert.ok(rms>.01&&rms<.06)
  }
})
