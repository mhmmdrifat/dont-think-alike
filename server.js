import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {readFile} from 'node:fs/promises'
import {randomInt,randomUUID} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import {Server} from 'socket.io'
import QRCode from 'qrcode'
import {decks,answerKey,prompts} from './catalog.js'
import {label} from './indonesian.js'
import {checkEntry} from './entry.js'
import {localJudge} from './device.js'
import {award,canonical,evaluate,semanticJudge} from './scoring.js'

const files=new Map([
  ['/','index.html'],['/one','index.html'],['/pass.js','pass.js'],['/round.js','round.js'],['/index.html','index.html'],['/play.html','play.html'],
  ['/online.js','online.js'],['/sound.js','sound.js'],['/music.js','music.js'],['/online.css','online.css'],['/OFL.txt','OFL.txt'],['/VT323-Regular.ttf','VT323-Regular.ttf']
])
const types={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css',ttf:'font/ttf',txt:'text/plain'}
const avatarCount=12
const avatars=Array.from({length:avatarCount},(_,i)=>i)
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ'
const clean=v=>typeof v==='string'?v.trim().replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,''):''
const online=p=>!!p.socket
const publicSeat=({id,name,avatar,score,socket,answer})=>({id,name,avatar,score,online:!!socket,locked:answer!==undefined})
function reset(p){
  Object.assign(p,{answer:undefined,score:0,streak:0,points:0,reason:null,bonus:false,solo:false})
}

// A one-phone game gets only the five cards it needs for each selectable topic.
// No room, seat tokens, provider secrets or other players' submissions are sent.
export function passPack(pick=randomInt){
  const pack={}
  for(const [topic,deck] of decks){
    const pool=deck.slice()
    pack[topic]=Array.from({length:5},()=>{
      const [{id,en,examples}]=pool.splice(pick(pool.length),1)
      const {terms,spelling,closed}=prompts.get(id)
      return {id,en,examples,closed,words:[...terms].map(([raw,key])=>[raw,key,spelling.get(raw),label(key)])}
    })
  }
  return pack
}

function passConnection(socket,ai,pick){
  const attempts=new Map()
  let pending=false
  socket.emit('pass:pack',{decks:passPack(pick),ai:!!ai})
  // Only an unresolved guess for a real open prompt may reach the shared judge.
  // Authoritative multiplayer scoring is isolated on a separate connection.
  socket.on('pass:check',async(data,reply)=>{
    if(typeof reply!=='function')return
    const {question,seat}=data??{}
    const text=clean(data?.text)
    const prompt=prompts.get(question)
    if(!ai||pending||!prompt||prompt.closed||!Number.isInteger(seat)||seat<0||seat>=10||
       !text||text.length>48||checkEntry(question,text,true)||!checkEntry(question,text)){
      return reply({error:'retry'})
    }
    const id=seat+':'+prompt.en
    const used=attempts.get(id)??0
    if(used>=2)return reply({error:'unavailable'})
    attempts.set(id,used+1)
    pending=true
    try{
      const result=await ai(question,text)
      if(!result.valid)return reply({error:'retry'})
      reply({key:answerKey(question,text),alias:answerKey(question,result.term)})
    }catch{reply({error:'unavailable'})}
    finally{pending=false}
  })
}

export function createGame({roundMs=10000,ai=null,compare=null,pick=randomInt}={}){
  const rooms=new Map()
  const http=createServer(async(req,res)=>{
    const send=(status,type,data)=>{res.writeHead(status,{'Content-Type':type,'X-Content-Type-Options':'nosniff','Cache-Control':'no-store'});res.end(data)}
    try{
      const u=new URL(req.url,'http://localhost')
      if(u.pathname==='/health')return send(200,'text/plain','ok')
      if(u.pathname==='/invite.png'){
        const dest=new URL(u.searchParams.get('link'))
        if(!['http:','https:'].includes(dest.protocol)||dest.host!==req.headers.host||dest.username||dest.password||
          !/^[A-Z]{4}$/.test(dest.searchParams.get('room')||'')||dest.href.length>256)return send(400,'text/plain','Invalid invite')
        return send(200,'image/png',await QRCode.toBuffer(dest.href,{width:360,margin:4}))
      }
      const file=files.get(u.pathname)
      if(!file)return send(404,'text/plain','Not found')
      send(200,types[file.split('.').pop()],await readFile(new URL(file,import.meta.url)))
    }catch{send(400,'text/plain','Unavailable')}
  })
  const io=new Server(http,{maxHttpBufferSize:4096,perMessageDeflate:false})
  // A preview exposes only icon availability. Seats survive disconnects for resume.
  function taken(r,socket){
    const used=r.players.map(p=>p.avatar)
    for(const [other,hold] of r.previews)if(other!==socket&&hold)used.push(hold.avatar)
    return used
  }
  function availability(r){
    for(const socket of r.previews.keys()){
      socket.emit('availability',{code:r.code,taken:taken(r,socket),topic:r.topic})
    }
  }
  function clearPreviews(r){
    for(const [socket,hold] of r.previews){
      clearTimeout(hold?.timer)
      socket.emit('availability',{code:r.code,taken:[],closed:true})
    }
    r.previews.clear()
  }
  function broadcast(r){
    if(r.phase==='lobby')availability(r)
    r.updated=Date.now()
    const {phase,code,host,lang,turn,round,question,deadline,mode}=r
    const players=r.players.map(p=>({
      ...publicSeat(p),...(phase==='reveal'?{answer:p.answer??'',points:p.points,reason:p.reason,frequency:p.frequency,matchedAs:p.matchedAs,solo:p.solo,bonus:p.bonus}:{})
    }))
    const state={phase,topic:r.topic,code,host,lang,turn,round,question,deadline,mode,players,relevance:true,ai:!!ai,device:!!compare,now:r.updated}
    if(phase==='reveal')state.examples=r.examples
    for(const p of r.players)p.socket?.emit('state',state)
  }
  function closeRoom(r){
    clearPreviews(r)
    rooms.delete(r.code)
    clearTimeout(r.timer)
    for(const p of r.players)p.socket?.disconnect(true)
  }
  const sweep=setInterval(()=>{
    for(const r of rooms.values()){
      if(Date.now()-r.updated>(r.players.some(online)?3600000:300000))closeRoom(r)
    }
  },30000).unref()
  function hostCheck(r){
    if(!r.players.some(p=>p.id===r.host && online(p)))r.host=r.players.find(online)?.id
  }
  async function finish(r){
    if(r.phase!=='ask')return
    clearTimeout(r.timer)
    r.phase='judging'
    broadcast(r)
    // An answer sent before the cutoff counts even if the provider finishes later.
    await Promise.allSettled(r.players.map(p=>p.pending).filter(Boolean))
    const verified=r.players.map(p=>p.verified)
    const result=await evaluate(r.question,r.players.map(p=>p.answer??''),{verified,compare})
    if(rooms.get(r.code)!==r)return
    r.players.forEach((p,i)=>{p.matchedAs=result.matches[i];p.frequency=result.frequency[i]})
    award(r.players,result.reasons)
    const key=a=>answerKey(r.question,a)
    const used=new Set(r.players.map(p=>key(p.answer??'')))
    r.examples=r.examples.filter(a=>!used.has(key(a))).slice(0,3)
    r.mode=result.mode
    r.phase='reveal'
    broadcast(r)
  }
  function ask(r){
    if(!r.deck.length)r.deck=decks.get(r.topic).slice()
    // A short deck can refill partway through a rematch.
    if(!r.round)r.played=new Set()
    const choices=r.deck.filter(q=>!r.played.has(q))
    const q=choices[pick(choices.length)]
    r.played.add(q)
    r.deck.splice(r.deck.indexOf(q),1)
    r.round++
    r.turn=randomUUID()
    r.question=q[r.lang]
    r.examples=r.lang==='id'?q.examples:[]
    r.deadline=Date.now()+roundMs
    r.phase='ask'
    r.mode=null
    for(const p of r.players)Object.assign(p,{answer:undefined,verified:null,attempts:0,pending:null})
    r.timer=setTimeout(()=>finish(r),roundMs)
  }
  io.on('connection',socket=>{
    if(socket.handshake.auth?.mode==='pass')return passConnection(socket,ai,pick)
    socket.emit('features',{avatarCount,topics:[...decks.keys()]})
    let room,seat,preview
    function unwatch(){
      if(!preview)return
      const hold=preview.previews.get(socket)
      clearTimeout(hold?.timer)
      preview.previews.delete(socket)
      if(hold)availability(preview)
      preview=null
    }
    let windowStart=Date.now(),count=0
    function detach(explicit){
      if(!seat||seat.socket!==socket)return
      const r=room
      seat.socket=null
      if(explicit)seat.token=null
      // Freeze standings until rematch, even when a winner leaves.
      if(explicit && r.phase==='lobby')r.players=r.players.filter(p=>p!==seat)
      seat=room=null
      hostCheck(r)
      if(!r.players.length)closeRoom(r)
      else broadcast(r)
    }
    socket.on('disconnect',()=>{unwatch();detach(false)})
    function handle(event,action){
      socket.on(event,(payload,ack)=>{
        if(typeof ack!=='function')return
        if(Date.now()-windowStart>10000){count=0;windowStart=Date.now()}
        if(++count>65)return ack({ok:false,error:'busy'})
        const d=payload&&typeof payload==='object'?payload:{}
        if(!['create','join','resume','watch','hold'].includes(event)&&seat?.socket!==socket)return ack({ok:false,error:'missing'})
        const error=action(d)
        if(error instanceof Promise){
          const activeRoom=room
          error.then(reason=>{
            if(reason)return ack({ok:false,error:reason})
            ack({ok:true})
            if(rooms.get(activeRoom.code)===activeRoom)broadcast(activeRoom)
          },()=>ack({ok:false,error:'unavailable'}))
          return
        }
        if(error)return ack(typeof error==='string'?{ok:false,error}:{ok:false,...error})
        const welcome=['create','join','resume'].includes(event)
        ack({ok:true,...(welcome?{id:seat.id,code:room.code,token:seat.token}:{})})
        if(room)broadcast(room)
      })
    }
    handle('watch',d=>{
      if(seat)return 'active'
      unwatch()
      const code=clean(d.code).toUpperCase()
      if(!code)return
      const r=rooms.get(code)
      if(!r)return 'missing'
      if(r.phase!=='lobby')return 'started'
      preview=r
      r.previews.set(socket,null)
      socket.emit('availability',{code,taken:taken(r,socket),topic:r.topic})
    })
    handle('hold',d=>{
      const r=preview
      if(!r||!r.previews.has(socket)||d.code!==r.code)return 'missing'
      if(!avatars.includes(d.avatar)||taken(r,socket).includes(d.avatar))return 'avatar'
      clearTimeout(r.previews.get(socket)?.timer)
      const timer=setTimeout(()=>{
        r.previews.set(socket,null)
        availability(r)
      },30000).unref()
      r.previews.set(socket,{avatar:d.avatar,timer})
      availability(r)
    })
    for(const action of ['create','join','resume']){
      handle(action,d=>{
        if(seat)return 'active'
        const code=clean(d.code).toUpperCase()
        let r=rooms.get(code)
        if(action==='resume'){
          const p=r?.players.find(x=>x.token && x.token===d.token)
          if(!p)return 'expired'
          const previous=p.socket
          p.socket=socket
          previous?.disconnect(true)
          unwatch();seat=p;room=r;hostCheck(room)
          return
        }
        const name=clean(d.name)
        if(!name||name.length>16)return 'name'
        if(d.avatar!==undefined&&!avatars.includes(d.avatar))return 'avatar'
        if(action==='create'){
          const topic=d.topic??'daily'
          if(!decks.get(topic)?.length)return 'topic'
          if(rooms.size>=500)return 'busy'
          let code
          do{code=Array.from({length:4},()=>alphabet[randomInt(alphabet.length)]).join('')}while(rooms.has(code))
          r={code,topic,previews:new Map(),lang:d.lang==='en'?'en':'id',players:[],phase:'lobby',round:0,deck:[]}
          rooms.set(code,r)
        }
        if(!r)return 'missing'
        if(r.phase!=='lobby')return 'started'
        if(r.players.length>=10)return 'full'
        if(r.players.some(p=>p.name.normalize('NFKC').toLowerCase()===name.normalize('NFKC').toLowerCase()))return 'taken'
        const used=taken(r,socket)
        const avatar=d.avatar??avatars.find(i=>!used.includes(i))
        if(avatar===undefined||used.includes(avatar))return 'avatar'
        room=r
        seat={id:randomUUID(),token:randomUUID(),socket,name,avatar}
        reset(seat)
        room.players.push(seat)
        unwatch()
        hostCheck(room)
      })
    }
    handle('leave',()=>detach(true))
    handle('release',d=>{
      if(room.host!==seat.id||room.phase!=='lobby')return 'host'
      const i=room.players.findIndex(p=>p.id===d.id&&!p.socket)
      if(i===-1)return 'missing'
      room.players.splice(i,1)
    })
    handle('answer',d=>{
      if(room.phase!=='ask'||d.turn!==room.turn||Date.now()>=room.deadline)return 'late'
      if(seat.answer!==undefined||seat.pending)return 'locked'
      const answer=clean(d.text)
      if(!canonical(answer)||answer.length>48)return 'answer'
      const feedback=checkEntry(room.question,answer,!!(ai||compare?.relevance))
      if(feedback)return feedback
      const r=room,p=seat
      function lock(){
        p.answer=answer
        if(r.players.every(player=>player.answer!==undefined))void finish(r)
      }
      if(!ai||!checkEntry(r.question,answer))return lock()
      if(++p.attempts>2)return 'unavailable'
      p.pending=Promise.resolve().then(()=>ai(r.question,answer)).then(result=>{
        if(rooms.get(r.code)!==r||r.turn!==d.turn)return 'late'
        if(!result.valid)return 'retry'
        p.verified=result.term
        lock()
      }).catch(()=>'unavailable').finally(()=>{p.pending=null})
      return p.pending
    })
    for(const [event,phase] of [['start','lobby'],['next','reveal'],['rematch','final']]){
      handle(event,()=>{
        if(room.host!==seat.id||room.phase!==phase)return 'host'
        if(event==='start'){
          if(room.players.filter(online).length<2)return 'few'
          clearPreviews(room)
          room.players=room.players.filter(online)
        }
        if(event==='rematch'){
          room.players=room.players.filter(online)
          room.players.forEach(reset)
          Object.assign(room,{phase:'lobby',round:0,turn:null,question:null,deadline:null,mode:null})
        }else if(room.round===5)room.phase='final'
        else ask(room)
      })
    }
  })
  return {
    listen:(port,host)=>new Promise((resolve,reject)=>{http.once('error',reject);http.listen(port,host,resolve)}),
    address:()=>http.address(),
    async close(){clearInterval(sweep);for(const r of rooms.values())closeRoom(r);await io.close()}
  }
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const keyFile=process.env.OPENAI_API_KEY_FILE
  const ai=semanticJudge({...process.env,OPENAI_API_KEY:keyFile?readFileSync(keyFile,'utf8').trim():process.env.OPENAI_API_KEY})
  const compare=localJudge(!ai&&process.env.ENABLE_DEVICE_AI==='true')
  const game=createGame({ai,compare})
  await game.listen(Number(process.env.PORT||3000),process.env.HOST||'0.0.0.0')
  console.log('Don’t Think Alike · port',game.address().port)
  for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>game.close())
}
