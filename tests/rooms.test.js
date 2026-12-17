import bank from '../questions.json' with {type:'json'}
const sample=(s,i)=>bank.find(q=>q.id===s.question||q.en===s.question).examples[i]
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { io } from 'socket.io-client';
import { createGame } from '../server.js';

const LIMIT = 4000;
function client(port) {
  const socket = io(`http://127.0.0.1:${port}`, { transports: ['websocket'], reconnection: false, forceNew: true });
  let current;
  const listeners = new Set();
  socket.on('state', state => {
    current = state;
    for (const listener of [...listeners]) listener(state);
  });
  return {
    socket,
    ready: new Promise((resolve, reject) => {
      socket.once('connect', resolve);
      socket.once('connect_error', reject);
    }),
    state: () => current,
    wait(predicate, label = 'state') {
      if (current && predicate(current)) return Promise.resolve(current);
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => { listeners.delete(onState); reject(new Error(`Timed out waiting for ${label}; last state ${JSON.stringify(current)}`)); }, LIMIT);
        const onState = state => {
          if (!predicate(state)) return;
          clearTimeout(timer); listeners.delete(onState); resolve(state);
        };
        listeners.add(onState);
      });
    },
    request(event, payload = {}) {
      return new Promise((resolve, reject) => {
        socket.timeout(LIMIT).emit(event, payload, (error, response) => error ? reject(error) : resolve(response));
      });
    },
  };
}
function ok(response) { assert.equal(response?.ok, true, JSON.stringify(response)); return response; }
function denied(response) { assert.equal(response?.ok, false, JSON.stringify(response)); assert.equal(typeof response.error, 'string'); }
function hidden(state) {
  assert.equal(Object.hasOwn(state,'examples'),false)
  for (const p of state.players) {
    assert.equal(Object.hasOwn(p,'matchedAs'),false)
    assert.equal(Object.hasOwn(p,'frequency'),false)
    assert.equal(Object.hasOwn(p, 'answer'), false, `answer leaked for ${p.name}`);
    assert.equal(Object.hasOwn(p, 'points'), false, `points leaked for ${p.name}`);
  }
}

async function setup(t,options={}) {
  const app = createGame({ roundMs: 1000, ...options });
  await app.listen(0, '127.0.0.1');
  const clients = [];
  t.after(async () => { for (const c of clients) c.socket.disconnect(); await app.close(); });
  async function connect() { const c = client(app.address().port); clients.push(c); await c.ready; return c; }
  return { connect };
}

test('private answers, host controls, reconnect, scoring and five-round rematch', async t => {
  const { connect } = await setup(t);
  const host = await connect(), guest = await connect(), third = await connect();
  const h = ok(await host.request('create', { name: 'Host', avatar: 0, lang: 'id' }));
  const g = ok(await guest.request('join', { name: 'Guest', avatar: 1, code: h.code }));
  const p = ok(await third.request('join', { name: 'Third', avatar: 2, code: h.code }));
  assert.match(h.code, /^[A-Z]{4}$/);
  assert.equal(new Set([h.id, g.id, p.id]).size, 3);
  await host.wait(s => s.phase === 'lobby' && s.players.length === 3);
  denied(await guest.request('start'));
  ok(await host.request('start'));
  let state = await host.wait(s => s.phase === 'ask' && s.round === 1);
  assert.equal(state.host, h.id);
  hidden(state);
  const firstTurn = state.turn;
  ok(await host.request('answer', { turn: firstTurn, text: sample(state,0) }));
  denied(await host.request('answer', { turn: firstTurn, text: 'different' }));
  hidden(await guest.wait(s => s.phase === 'ask' && s.players.some(x => x.id === h.id && x.locked)));
  guest.socket.disconnect();
  await host.wait(s => s.players.some(x => x.id === g.id && !x.online), 'guest disconnect');
  const resumed = await connect();
  const resume = ok(await resumed.request('resume', { code: h.code, token: g.token }));
  assert.equal(resume.id, g.id);
  hidden(await resumed.wait(s => s.phase === 'ask' && s.players.some(x => x.id === g.id && x.online)));
  ok(await resumed.request('answer', { turn: firstTurn, text: sample(state,0).toUpperCase() }));
  ok(await third.request('answer', { turn: firstTurn, text: sample(state,1) }));
  state = await host.wait(s => s.phase === 'reveal' && s.turn === firstTurn);
  const scores = Object.fromEntries(state.players.map(x => [x.id, x.score]));
  assert.equal(state.players.find(x => x.id === h.id).points, 0);
  assert.equal(state.players.find(x => x.id === g.id).points, 0);
  assert.equal(state.players.find(x => x.id === p.id).points, 150);
  denied(await host.request('answer', { turn: firstTurn, text: 'late' }));
  denied(await resumed.request('next'));
  const questions = new Set([state.question]);
  const turns = new Set([firstTurn]);
  for (let round = 2; round <= 5; round++) {
    ok(await host.request('next'));
    state = await host.wait(s => s.phase === 'ask' && s.round === round);
    assert.equal(questions.has(state.question), false, 'question repeated');
    assert.equal(turns.has(state.turn), false, 'turn token reused');
    questions.add(state.question); turns.add(state.turn); hidden(state);
    denied(await host.request('answer', { turn: firstTurn, text: 'stale' }));
    for (const [c, text] of [[host, sample(state,0)], [resumed, sample(state,1)], [third, sample(state,2)]]) {
      ok(await c.request('answer', { turn: state.turn, text }));
    }
    state = await host.wait(s => s.phase === 'reveal' && s.round === round);
    for (const player of state.players) {
      assert.ok(player.points >= 100, `unique answer should earn at least 100: ${JSON.stringify(player)}`);
      assert.equal(player.score, scores[player.id] + player.points, 'total must include round points exactly once');
      scores[player.id] = player.score;
    }
  }
  ok(await host.request('next'));
  state = await host.wait(s => s.phase === 'final');
  assert.equal(state.round, 5);
  denied(await resumed.request('rematch'));
  ok(await host.request('rematch'));
  state = await host.wait(s => s.phase === 'lobby');
  assert.equal(state.players.length, 3);
  for (const player of state.players) assert.equal(player.score, 0);
});

test('deadline reveals unanswered players and rejects late submissions', async t => {
  const { connect } = await setup(t);
  const host = await connect(), guest = await connect();
  const h = ok(await host.request('create', { name: 'Host', avatar: 0, lang: 'en' }));
  const g = ok(await guest.request('join', { name: 'Guest', avatar: 1, code: h.code }));
  ok(await host.request('start'));
  const ask = await host.wait(s => s.phase === 'ask');
  ok(await host.request('answer', { turn: ask.turn, text: sample(ask,0) }));
  const reveal = await host.wait(s => s.phase === 'reveal' && s.turn === ask.turn, 'deadline reveal');
  assert.equal(reveal.players.find(x => x.id === g.id).points, 0);
  denied(await guest.request('answer', { turn: ask.turn, text: 'too late' }));
});

test('room permits ten players and rejects an eleventh', async t => {
  const { connect } = await setup(t);
  const host = await connect();
  const h = ok(await host.request('create', { name: 'Host', avatar: 0, lang: 'id' }));
  for (let i = 1; i < 10; i++) {
    const c = await connect();
    ok(await c.request('join', { name: `Player${i}`, avatar: i, code: h.code }));
  }
  const full = await host.wait(s => s.phase === 'lobby' && s.players.length === 10);
  assert.equal(new Set(full.players.map(p => p.id)).size, 10);
  assert.equal(new Set(full.players.map(p => p.avatar)).size, 10);
  const extra = await connect();
  denied(await extra.request('join', { name: 'Extra', avatar: 0, code: h.code }));
});

test('host can release an offline lobby seat and invalidate its old token', async t => {
  const {connect}=await setup(t)
  const host=await connect(), second=await connect(), guest=await connect()
  const {code}=ok(await host.request('create',{name:'H'}))
  ok(await second.request('join',{name:'S',code}))
  const {id,token}=ok(await guest.request('join',{name:'G',code}))
  for(let i=0;i<7;i++)ok(await (await connect()).request('join',{name:'Other'+i,code}))
  denied(await host.request('release',{id}))
  guest.socket.disconnect()
  await host.wait(s=>s.players.some(p=>p.id===id&&!p.online))
  const replacement=await connect()
  denied(await replacement.request('join',{name:'G2',code}))
  denied(await second.request('release',{id}))
  ok(await host.request('release',{id}))
  const other=await connect()
  denied(await other.request('resume',{code,token}))
  ok(await replacement.request('join',{name:'G',code}))
})

test('a departure cannot rewrite a final tie, and the rematch drops the leaver',async t=>{
  const {connect}=await setup(t)
  const a=await connect(),b=await connect()
  const {code,token}=ok(await a.request('create',{name:'A'}))
  const guest=ok(await b.request('join',{name:'B',code}))
  ok(await a.request('start'))
  for(let round=1;round<=5;round++){
    const state=await a.wait(s=>s.phase==='ask'&&s.round===round)
    const {turn}=state
    ok(await a.request('answer',{turn,text:sample(state,0)}))
    ok(await b.request('answer',{turn,text:sample(state,1)}))
    await a.wait(s=>s.phase==='reveal'&&s.round===round)
    ok(await a.request('next'))
  }
  const final=await b.wait(s=>s.phase==='final')
  assert.deepEqual(final.players.map(p=>p.score),[550,550])
  ok(await a.request('leave'))
  const after=await b.wait(s=>s.phase==='final'&&s.host===guest.id)
  assert.deepEqual(after.players.map(p=>p.score),[550,550])
  denied(await a.request('resume',{code,token}))
  ok(await b.request('rematch'))
  const lobby=await b.wait(s=>s.phase==='lobby')
  assert.deepEqual(lobby.players.map(p=>p.name),['B'])
})

test('Indonesian room shows original text, HP equivalence and extra examples only on reveal',async t=>{
  const {connect}=await setup(t,{pick:()=>10})
  const a=await connect(),b=await connect(),c=await connect()
  const {code}=ok(await a.request('create',{name:'A'}))
  ok(await b.request('join',{name:'B',code}))
  ok(await c.request('join',{name:'C',code}))
  ok(await a.request('start'))
  const state=await a.wait(s=>s.phase==='ask')
  hidden(state)
  assert.equal(state.lang,'id')
  const turn=state.turn
  ok(await a.request('answer',{turn,text:'HP'}))
  const typo=await b.request('answer',{turn,text:'handphoen'})
  assert.equal(typo.suggestion,'handphone')
  ok(await b.request('answer',{turn,text:typo.suggestion}))
  hidden(await c.wait(s=>s.phase==='ask'&&s.players.filter(p=>p.locked).length===2))
  ok(await c.request('answer',{turn,text:'ponsel'}))
  const result=await c.wait(s=>s.phase==='reveal')
  assert.deepEqual(result.players.map(p=>p.answer),['HP','handphone','ponsel'])
  assert.ok(result.players.every(p=>p.reason==='match'&&p.matchedAs==='HP'&&p.points===0))
  assert.equal(result.examples.length,3)
  assert.ok(!result.examples.includes('HP'))
})

test('scores are final even if a host or guest sends a forged review',async t=>{
  const {connect}=await setup(t,{pick:()=>0})
  const a=await connect(),b=await connect(),c=await connect()
  const {code}=ok(await a.request('create',{name:'A'}))
  const {id}=ok(await b.request('join',{name:'B',code}))
  ok(await c.request('join',{name:'C',code}))
  ok(await a.request('start'))
  const {turn}=await a.wait(s=>s.phase==='ask')
  ok(await a.request('answer',{turn,text:'telur'}))
  denied(await b.request('answer',{turn,text:'zzzxxxzzz'}))
  denied(await c.request('answer',{turn,text:'HP'}))
  ok(await b.request('answer',{turn,text:'keju'}))
  ok(await c.request('answer',{turn,text:'cheese'}))
  const reveal=await a.wait(s=>s.phase==='reveal')
  assert.deepEqual(reveal.players.map(p=>p.score),[150,0,0])
  for(const client of [a,b]){
    const reply=await client.socket.timeout(150).emitWithAck('review',{id,turn,accept:true}).catch(()=>null)
    assert.ok(!reply?.ok)
  }
  ok(await a.request('next'))
  const after=await c.wait(s=>s.phase==='ask'&&s.round===2)
  assert.deepEqual(after.players.map(p=>p.score),[150,0,0])
})

test('icons are exclusive during simultaneous joins, disconnect and release',async t=>{
  const {connect}=await setup(t)
  const a=await connect(),b=await connect(),c=await connect()
  const {code}=ok(await a.request('create',{name:'A',avatar:11}))
  denied(await b.request('join',{code,name:'B',avatar:11}))
  const players=[b,c]
  const results=await Promise.all(players.map((p,i)=>p.request('join',{code,name:'Guest'+i,avatar:8})))
  const winner=results.findIndex(r=>r.ok)
  assert.equal(results.filter(r=>r.ok).length,1)
  const {id}=results[winner]
  players[winner].socket.disconnect()
  const other=players[1-winner]
  await a.wait(s=>s.players.some(p=>p.id===id&&!p.online))
  denied(await other.request('join',{code,name:'Other',avatar:8}))
  ok(await a.request('release',{id}))
  ok(await other.request('join',{code,name:'Other',avatar:8}))
})

test('the host selects the topic and guests cannot override it',async t=>{
  const {connect}=await setup(t)
  const a=await connect(),b=await connect()
  denied(await a.request('create',{name:'A',topic:'bad'}))
  const {code}=ok(await a.request('create',{name:'A',topic:'geography'}))
  ok(await b.request('join',{code,name:'B',topic:'kpop'}))
  assert.equal((await b.wait(s=>s.phase==='lobby')).topic,'geography')
})

test('guest selections reserve only one icon and cannot displace other players',async t=>{
  const {connect}=await setup(t)
  const a=await connect(),b=await connect(),c=await connect()
  const {code}=ok(await a.request('create',{name:'A',avatar:2}))
  for(const p of [b,c])ok(await p.request('watch',{code}))
  denied(await c.request('hold',{code,avatar:2}))
  ok(await b.request('hold',{code,avatar:3}))
  denied(await c.request('hold',{code,avatar:3}))
  denied(await c.request('join',{name:'C',code,avatar:3}))
  ok(await b.request('hold',{code,avatar:4}))
  ok(await c.request('join',{name:'C',code,avatar:3}))
  ok(await b.request('join',{name:'B',code,avatar:4}))
  const room=await a.wait(s=>s.players.length===3)
  assert.deepEqual(room.players.map(p=>p.avatar),[2,3,4])
})

test('each selected deck supplies five distinct prompts and survives rematch',async t=>{
  const {decks}=await import('../catalog.js')
  const {connect}=await setup(t)
  for(const topic of ['geography','kpop','trivia']){
    const host=await connect(),guest=await connect()
    const {code}=ok(await host.request('create',{name:'Host',topic,lang:'en'}))
    ok(await guest.request('join',{name:'Guest',code}))
    for(let game=1;game<=3;game++){
      ok(await host.request('start'))
      const seen=new Set()
      for(let i=1;i<=5;i++){
        const s=await guest.wait(x=>x.phase==='ask'&&x.round===i)
        assert.equal(s.topic,topic)
        const q=decks.get(topic).find(q=>q.en===s.question)
        assert.ok(q&&!seen.has(q.en))
        seen.add(q.en)
        hidden(s)
        ok(await host.request('answer',{turn:s.turn,text:q.examples[0]}))
        ok(await guest.request('answer',{turn:s.turn,text:q.examples[1]}))
        const r=await host.wait(x=>x.phase==='reveal'&&x.round===i)
        assert.ok(r.players.every(p=>p.reason==='unique'))
        ok(await host.request('next'))
      }
      await guest.wait(s=>s.phase==='final')
      ok(await host.request('rematch'))
      assert.equal((await guest.wait(s=>s.phase==='lobby')).topic,topic)
    }
  }
})

test('both players see separate 100-point awards for taipei and Tokyo',async t=>{
  const {decks}=await import('../catalog.js')
  const index=decks.get('geography').findIndex(q=>q.examples.includes('Tokyo'))
  assert.ok(index>=0)
  const compare=async(_,pairs)=>pairs.map(()=>true)
  compare.relevance=async(_,items)=>items.map(()=>true)
  const {connect}=await setup(t,{pick:()=>index,compare})
  const a=await connect(),b=await connect()
  const {code}=ok(await a.request('create',{name:'A',topic:'geography'}))
  ok(await b.request('join',{name:'B',code}))
  ok(await a.request('start'))
  const {turn,question}=await a.wait(s=>s.phase==='ask')
  assert.equal(question,'Sebut satu ibu kota negara di Asia selain Indonesia.')
  ok(await a.request('answer',{turn,text:'taipei'}))
  ok(await b.request('answer',{turn,text:'Tokyo'}))
  for(const client of [a,b]){
    const reveal=await client.wait(s=>s.phase==='reveal')
    assert.equal(reveal.mode,'local')
    assert.deepEqual(reveal.players.map(p=>[p.answer,p.reason,p.points,p.score]),[
      ['taipei','unique',100,100],['Tokyo','unique',100,100]
    ])
  }
})

test('private retry and correction keep the turn open until an actual accepted answer',async t=>{
  const {connect}=await setup(t,{pick:()=>10,roundMs:2500})
  const a=await connect(),b=await connect(),c=await connect()
  const {code}=ok(await a.request('create',{name:'A'}))
  for(const [client,name] of [[b,'B'],[c,'C']])ok(await client.request('join',{code,name}))
  ok(await a.request('start'))
  const {turn,deadline}=await c.wait(s=>s.phase==='ask')
  for(const text of ['a','notawordxyz','zzzxxxzzz']){
    const r=await a.request('answer',{turn,text,confirm:true})
    denied(r)
    assert.equal(r.error,'retry')
  }
  const typo=await a.request('answer',{turn,text:'handphoen'})
  denied(typo)
  assert.equal(typo.error,'suggest')
  assert.equal(typo.suggestion,'handphone')
  ok(await b.request('answer',{turn,text:'HP'}))
  const pending=await c.wait(s=>s.players[1].locked)
  assert.equal(pending.deadline,deadline)
  hidden(pending)
  assert.equal(pending.players[0].locked,false)
  assert.ok(!JSON.stringify(pending).includes('handphone'))
  ok(await a.request('answer',{turn,text:typo.suggestion}))
  ok(await c.request('answer',{turn,text:'dompet'}))
  const result=await c.wait(s=>s.phase==='reveal')
  assert.deepEqual(result.players.map(p=>p.points),[0,0,150])
  assert.deepEqual(result.players.map(p=>p.frequency),[2,2,1])
  assert.equal(result.players[2].solo,true)
})

test('OpenAI checks only unknown guesses, returns private retries and never rechecks on reveal',async t=>{
  const calls=[]
  const ai=async(q,answer)=>{
    calls.push(answer)
    if(answer==='payung merah')return {valid:false,term:''}
    if(answer==='buah yuzu')return {valid:true,term:'yuzu'}
    if(answer==='yuzu')return {valid:true,term:'yuzu'}
    throw Error('unexpected request')
  }
  const {connect}=await setup(t,{pick:()=>0,ai,roundMs:2400})
  const a=await connect(),b=await connect(),c=await connect()
  const {code}=ok(await a.request('create',{name:'A'}))
  ok(await b.request('join',{code,name:'B'}));ok(await c.request('join',{code,name:'C'}))
  ok(await a.request('start'))
  const {turn}=await a.wait(s=>s.phase==='ask')
  assert.equal((await a.request('answer',{turn,text:'payung merah'})).error,'retry')
  ok(await b.request('answer',{turn,text:'telur'}))
  const waiting=await c.wait(s=>s.players[1].locked)
  hidden(waiting)
  assert.equal(waiting.players[0].locked,false)
  ok(await a.request('answer',{turn,text:'buah yuzu'}))
  ok(await c.request('answer',{turn,text:'yuzu'}))
  const result=await c.wait(s=>s.phase==='reveal')
  assert.deepEqual(result.players.map(p=>p.points),[0,150,0])
  assert.equal(result.mode,'ai')
  assert.deepEqual(calls,['payung merah','buah yuzu','yuzu'])
})

test('unavailable AI cannot lock an unknown answer and local terms still work',async t=>{
  let count=0
  const {connect}=await setup(t,{pick:()=>0,ai:async()=>{count++;throw Error('unavailable')}})
  const a=await connect(),b=await connect()
  const {code}=ok(await a.request('create',{name:'A'}))
  ok(await b.request('join',{code,name:'B'}))
  ok(await a.request('start'))
  const {turn}=await a.wait(s=>s.phase==='ask')
  for(const text of ['yuzu','kue lapis legit','puding mangga']){
    assert.equal((await a.request('answer',{turn,text})).error,'unavailable')
  }
  assert.equal(count,2)
  ok(await a.request('answer',{turn,text:'telur'}))
  ok(await b.request('answer',{turn,text:'keju'}))
  assert.deepEqual((await a.wait(s=>s.phase==='reveal')).players.map(p=>p.points),[100,100])
})

test('a pending answer submitted before timeout counts once, even after the timer ends',async t=>{
  let release
  const hold=new Promise(resolve=>{release=resolve})
  const {connect}=await setup(t,{pick:()=>0,ai:()=>hold,roundMs:350})
  const a=await connect(),b=await connect()
  const {code}=ok(await a.request('create',{name:'A'}))
  ok(await b.request('join',{code,name:'B'}))
  ok(await a.request('start'))
  const {turn}=await a.wait(s=>s.phase==='ask')
  const checking=a.request('answer',{turn,text:'yuzu'})
  denied(await a.request('answer',{turn,text:'keju'}))
  const judging=await b.wait(s=>s.phase==='judging')
  hidden(judging)
  denied(await b.request('answer',{turn,text:'keju'}))
  release({valid:true,term:'yuzu'})
  ok(await checking)
  const result=await b.wait(s=>s.phase==='reveal')
  assert.deepEqual(result.players.map(p=>p.points),[150,0])
})
