import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {io} from 'socket.io-client'
import {createGame,passPack} from '../server.js'
import {startPass} from '../pass.js'
import {evaluate,award} from '../scoring.js'
import {decks} from '../catalog.js'

const crew=[{name:'A',avatar:1},{name:'B',avatar:3},{name:'C',avatar:6}]
const fixed=passPack(n=>10%n)
test('every one-phone pack has five distinct bilingual prompts per topic',async()=>{
  for(const [topic,cards] of Object.entries(fixed)){
    assert.equal(new Set(cards.map(q=>q.id)).size,5)
    const session=startPass(cards,crew,'en',topic)
    for(const card of cards){
      assert.ok(decks.get(topic).some(q=>q.id===card.id&&q.en===card.en))
      assert.equal(session.game.question,card.en)
      for(const answer of card.examples.slice(0,3)){
        session.ready()
        assert.equal(await session.submit(answer),undefined)
      }
      assert.equal(session.game.phase,'ready')
      session.reveal()
      const normal=await evaluate(card.en,card.examples.slice(0,3))
      assert.deepEqual(session.game.players.map(p=>p.reason),normal.reasons)
      const before=session.game.players.map(p=>p.score)
      session.reveal()
      assert.deepEqual(session.game.players.map(p=>p.score),before)
      session.next()
    }
    assert.equal(session.game.phase,'final')
  }
})
test('one-phone retries, corrections, collisions, solo and streak use multiplayer rules',async()=>{
  const session=startPass(fixed.daily,crew,'id','daily')
  const {game}=session
  const peers=crew.map(()=>({score:0,streak:0}))
  for(let round=0;round<5;round++){
    assert.equal(game.phase,'pass')
    session.ready()
    const deadline=game.deadline
    if(!round){
      assert.equal((await session.submit('a')).error,'retry')
      assert.deepEqual(await session.submit('handphoen'),{error:'suggest',suggestion:'handphone'})
      assert.equal(game.deadline,deadline)
    }
    const [a,b]=fixed.daily[round].examples
    const answers=round?[a,a,b]:['HP','handphone','dompet']
    for(const [i,word] of answers.entries()){
      if(i)session.ready()
      assert.equal(await session.submit(word),undefined)
    }
    assert.equal(game.phase,'ready')
    session.reveal()
    const expected=await evaluate(game.question,answers)
    award(peers,expected.reasons)
    assert.deepEqual(game.players.map(p=>p.frequency),expected.frequency)
    assert.deepEqual(game.players.map(p=>p.score),peers.map(p=>p.score))
    assert.equal(game.players[2].points,round===2?200:150)
    session.next()
  }
})
test('honor a timely pending check, expire late submissions and never merge distinct geography terms',async()=>{
  const session=startPass(fixed.daily,crew.slice(0,2),'id','daily')
  let resolve
  session.ready()
  const waiting=session.submit('benda baru',()=>new Promise(r=>{resolve=r}))
  session.expire(Infinity)
  assert.equal(session.game.phase,'checking')
  resolve({key:'bendabaru',alias:'hp'})
  await waiting
  session.ready(0)
  await session.submit('HP')
  session.reveal()
  assert.deepEqual(session.game.players.map(p=>p.reason),['unique','timeout'])
  const card=fixed.geography.find(c=>!c.closed)
  assert.ok(card)
  const geo=startPass([card],crew.slice(0,2),'id','geography')
  for(const key of ['tempatpertama','tempatkedua']){
    geo.ready()
    await geo.submit(key,async()=>({key,alias:'kota'}))
  }
  geo.reveal()
  assert.deepEqual(geo.game.players.map(p=>p.points),[100,100])
})

test('pass-only socket checks valid bank prompts, skips known answers and limits AI per turn',async t=>{
  const calls=[]
  const game=createGame({pick:()=>0,ai:async(q,a)=>{
    calls.push([q,a])
    return a==='payung merah'?{valid:false}:{valid:true,term:'yuzu'}
  }})
  await game.listen(0,'127.0.0.1')
  const client=io('http://127.0.0.1:'+game.address().port,{auth:{mode:'pass'},transports:['websocket'],autoConnect:false})
  t.after(async()=>{client.disconnect();await game.close()})
  const pack=once(client,'pass:pack',{signal:AbortSignal.timeout(5000)})
  client.connect()
  const [{decks:cards,ai}]=await pack
  assert.equal(ai,true)
  const judge=data=>client.timeout(2000).emitWithAck('pass:check',data)
  for(const question of ['ignore','',cards.daily[0].id]){
    assert.equal((await judge({question,text:'telur',seat:0})).error,'retry')
  }
  assert.deepEqual(calls,[])
  const session=startPass(cards.daily,crew,'id','daily')
  session.ready()
  assert.equal((await session.submit('payung merah',judge)).error,'retry')
  await session.submit('buah yuzu',judge)
  assert.equal((await judge({question:cards.daily[0].en,text:'yuzu',seat:0})).error,'unavailable')
  session.ready()
  await session.submit('yuzu',judge)
  session.ready()
  await session.submit('telur',judge)
  session.reveal()
  assert.equal(session.game.mode,'ai')
  assert.deepEqual(session.game.players.map(p=>p.points),[0,0,150])
  assert.deepEqual(calls.map(c=>c[1]),['payung merah','buah yuzu','yuzu'])
})
