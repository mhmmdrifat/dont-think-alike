// Hosted mode. play.html remains completely self contained.
;(()=>{
  const params=new URLSearchParams(location.search)
  let code=params.get('room')?.toUpperCase()||''
  let lang=params.get('lang')==='en'?'en':'id'
  let avatar=Math.floor(Math.random()*6),me=null,state=null,clock,draft='',busy=false
  const sessionKey='dta-seat-v1'
  const one=location.pathname==='/one'
  const socket=io({autoConnect:false,auth:one?{mode:'pass'}:{}})
  const notice=document.createElement('div')
  notice.id='notice'
  notice.setAttribute('role','alert')
  document.body.append(notice)
  let dismiss
  function warn(msg){
    clearTimeout(dismiss);notice.textContent=msg
    if(msg)dismiss=setTimeout(()=>notice.textContent='',4200)
  }
  const tr=(id,en)=>lang==='id'?id:en
  // The icon reflects the saved preference even when autoplay needs a gesture.
  const soundKey='dta-muted'
  let sfx,earlyContext,lastScene='',lobbySize=0
  import('./sound.js').then(({createSound})=>{
    sfx=createSound(menuMusic)
    unlock()
  }).catch(()=>{})
  try{muted=localStorage.getItem(soundKey)==='1'}catch{}
  function soundButton(){
    soundIcon()
    el('sound').setAttribute('aria-label',muted?tr('Nyalakan suara','Enable sound'):tr('Matikan suara','Mute sound'))
  }
  function cue(name){if(!muted)sfx?.play(name)}
  function menuMusic(){
    if(['home','identity','room','setup'].includes(screenBox.dataset.page))cue('menu')
  }
  function unlock(event){
    if(muted||document.hidden||event?.target?.closest?.('#sound'))return
    // Keep the first gesture even on a slow connection while sound.js loads.
    if(!sfx){
      try{earlyContext??=new AudioContext()}catch{return}
    }else sfx.unlock(earlyContext)
    menuMusic()
  }
  document.addEventListener('click',unlock,true)
  document.addEventListener('keydown',unlock,true)
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)sfx?.stop()
    else unlock()
  })
  el('sound').onclick=()=>{
    muted=!muted
    try{localStorage.setItem(soundKey,muted?'1':'0')}catch{}
    if(muted)sfx?.stop()
    else{unlock();cue('tap')}
    soundButton()
  }
  // Roster and lock updates must not replay a round or reveal.
  function sceneSound(s,p){
    const scene=[s.code,s.turn,s.phase].join('/')
    const changed=lastScene!==scene
    lastScene=scene
    if(changed)sfx?.stop({keepMenu:s.phase==='lobby'})
    if(s.phase==='lobby'){
      menuMusic()
      const count=s.players.filter(player=>player.online).length
      if(changed||count>lobbySize)cue('join')
      lobbySize=count
    }else if(changed&&s.phase==='ask'&&!p.locked&&s.deadline-s.now>9000){
      cue('round')
    }else if(changed&&s.phase==='reveal'){
      if(p.solo)cue('solo')
      else if(p.bonus)cue('streak')
      else cue(p.reason==='unique'?'unique':p.reason==='match'?'match':'miss')
    }else if(changed&&s.phase==='final'){
      const best=Math.max(...s.players.map(player=>player.score))
      cue(s.players.filter(player=>player.score===best).length>1?'tie':'victory')
    }
  }
  const errors={
    avatar:['Ikon sudah dipilih. Pilih yang lain.','Icon taken. Pick another.'],topic:['Pilih topik lain.','Choose another topic.'],
    missing:['Kode tidak ditemukan.','Room not found.'],expired:['Sesi berakhir. Masuk lagi.','Session expired. Join again.'],
    taken:['Nama sudah dipakai.','Name already taken.'],name:['Masukkan nama.','Enter your name.'],
    started:['Permainan sudah mulai.','This game has started.'],full:['Ruangan penuh.','Room full.'],
    host:['Tunggu host.','Wait for the host.'],few:['Minimal dua pemain.','Two players needed.'],
    answer:['Ketik jawaban dulu.','Enter an answer first.'],locked:['Jawaban terkunci.','Answer locked.'],
    late:['Waktu habis.','Too late.'],busy:['Coba sebentar lagi.','Try again in a moment.']
  }
  function syncIdentity(){
    const submit=document.querySelector('#identity .primary')
    if(!submit)return
    submit.disabled=!socket.connected||busy
    submit.textContent=submit.disabled?tr('Menghubungkan…','Connecting…'):submit.dataset.label
  }
  function send(event,data={},done=()=>{},feedback){
    if(busy)return
    if(!socket.connected){warn(tr('Menghubungkan…','Connecting…'));return}
    busy=true
    syncIdentity()
    socket.timeout(7500).emit(event,data,(err,reply)=>{
      busy=false
      syncIdentity()
      if(err){feedback?.({error:'unavailable'});warn(tr('Koneksi terganggu. Muat ulang.','Connection lost. Reload to reconnect.'));return}
      if(!reply.ok){
        if(feedback&&['retry','suggest','answer','unavailable'].includes(reply.error)){feedback(reply);return}
        if(feedback)feedback(reply)
        warn(tr(...(errors[reply.error]||errors.busy)))
        if(event==='resume'){clearSeat();landing()}
        return
      }
      done(reply)
    })
  }
  const action=(text,fn,cls='primary')=>'<button type="button" class="'+cls+'" data-action="'+fn+'">'+text+'</button>'
  const playLink=()=>'<a href="/one?lang='+lang+'">'+tr('Main bergantian · 1 HP','Pass & play · one phone')+'</a>'
  function clearSeat(){
    sfx?.stop();lastScene=''
    sessionStorage.removeItem(sessionKey)
    me=null;state=null;code=''
    history.replaceState(null,'','/')
  }
  function welcome(reply){
    warn('');watching='';me=reply.id;code=reply.code
    sessionStorage.setItem(sessionKey,JSON.stringify({code,token:reply.token}))
    history.replaceState(null,'','/?room='+code)
    if(state)render(state)
  }
  function setLang(value){
    lang=value
    document.documentElement.lang=lang
    soundButton()
    el('help').setAttribute('aria-label',tr('Cara main','How to play'))
    rules.innerHTML='<h2>'+tr('Cara main','How to play')+'</h2><p>'+
    (one?tr('Berikan HP sesuai nama di layar. Ketuk Saya siap untuk mulai. Buka jawaban bersama setelah giliran terakhir.','Pass the phone to the player on screen. Tap I’m ready to start. Reveal answers together after the last turn.')+'</p><p>':'')+
    tr('Semua pemain punya waktu 10 detik. Jawab dalam bahasa Indonesia atau Inggris.','Everyone has 10 seconds. Answer in Indonesian or English.')+'</p><p>'+
    tr('Jawaban unik +100. Sama, tidak valid, atau terlambat 0. Bonus +50 jika hanya kamu yang unik dan +50 saat tiga kali unik berturut-turut.','Unique +100. Matches, invalid answers and timeouts get 0. Earn +50 for the only unique answer and +50 on a three-round streak.')+'</p><p>'+
    tr('HP, hape, dan handphone dihitung sama. Nasi dan nasi goreng tetap berbeda.','HP, hape and handphone count as the same answer. Rice and fried rice stay separate.')+'</p><p>'+
    tr('Coba lagi jika jawaban belum dikenali. Kirim saran ejaan sekali lagi untuk konfirmasi. Waktu terus berjalan.','Retry if your answer is not recognized. Submit a spelling suggestion again to confirm. The clock keeps running.')+' '+
    ((one?passAI():state?.ai)?tr('Jawaban yang belum dikenali dikirim ke OpenAI untuk dinilai.','Unrecognized answers are sent to OpenAI for scoring.'):state?.device?tr('Kamus dan AI lokal memeriksa jawaban.','A dictionary and local AI check answers.'):tr('Kamus lokal mengenali sinonim dan typo umum.','A local dictionary recognizes common synonyms and typos.'))+'</p>'+
    '<button class="primary" onclick="rules.close()">'+tr('Mengerti','Got it')+'</button>'
  }
  function landing(){
    setLang(lang)
    show('<h2 class="banner">DON’T THINK<br>ALIKE<small>'+tr('BEDA ITU MENANG','THINK APART')+'</small></h2>'+
      '<div class="lobby"><div class="pair">'+jelly(0)+'<span>?</span>'+jelly(4)+'</div>'+
      '<p>'+tr('Unik <span class="good">+100</span> · Sama <span class="bad">0</span>','Unique <span class="good">+100</span> · Match <span class="bad">0</span>')+'</p>'+
      '<nav><button aria-pressed="'+(lang==='id')+'" data-action="id">Indonesia</button><button aria-pressed="'+(lang==='en')+'" data-action="en">English</button></nav>'+
      action(tr('Buat ruang','Create room'),'create')+action(tr('Gabung','Join room'),'join','secondary')+playLink()+'</div>','home')
    menuMusic()
  }
  // Each row describes the left half of an original 18px sprite.
  const crew=[
    ['Kepiting','Crab','#ff715c','#bf3859','#ffcb91',[
      '.........','.........','..a......','.ca.a.cc.','.aa.a.ak.','.aaaa.ak.','..ab..aa.','...baacaa','....aaaaa','..bbbaaaa','.a..abbbb','...a.bbbb','..a...ba.','.a....a..','.........','.........']],
    ['Ikan buntal','Pufferfish','#ffcf49','#ee7f32','#fff7c5',[
      '.........','......a..','...a..aa.','...aaaaaa','....acaab','..aaccaaa','.baaaakaa','...aaakaa','..baaaaaa','..baacccc','..acccccc','.b.cccccc','....bcccb','...abbbba','......b..','.........']],
    ['Penyu','Sea turtle','#62ea9a','#179c83','#f2fe9c',[
      '.........','.......bb','......baa','.....baaa','....bbccc','....bcaac','..a.baaka','.aabbaaka','.aabbbaaa','.ab..bcca','.....bbbb','...aaaccc','..aabbbba','..ab...bb','.........','.........']],
    ['Cumi','Squid','#c89bff','#8854df','#f5dcff',[
      '........a','.......ac','......acc','.....acca','....aaaaa','...aabaaa','..abbaaaa','....aacka','....aaaka','....baaaa','.....bbbb','....a.ab.','...aa.aba','...b...b.','....b....','.........']],
    ['Bintang laut','Starfish','#ff92c8','#e05091','#ffef99',[
      '.........','........c','........a','.......aa','.......ac','.ccaaaaaa','..aaacaka','...aaakaa','....aaaaa','....bacaa','....baaaa','....aabbb','...aaab..','...cab...','...bb....','.........']],
    ['Paus','Whale','#79caff','#4b76dd','#cef7ff',[
      '......cc.','.....c..c','........c','.........','......aaa','....aaccc','...aacaaa','..aaaaaaa','..aaaakaa','.baaaakaa','.bbaaaaaa','..baaaccc','...bccccb','....bbccc','......bbb','.........']]
  ]
  let avatarCount=colors.length
  function character(i){
    if(i<colors.length)return jelly(i)
    const [,name,a,b,c,rows]=crew[i-colors.length]
    const palette={a,b,c,k:'#071129'}
    const pixels=rows.map((row,y)=>Array.from(row,(key,x)=>key==='.'?'':
      '<path fill="'+palette[key]+'" d="M'+x+' '+y+'h1v1h-1z M'+(17-x)+' '+y+'h1v1h-1z"/>').join('')).join('')
    return '<svg aria-hidden="true" data-creature="'+name+'" class="sprite" style="--glow:'+a+'50" viewBox="0 -1 18 18" shape-rendering="crispEdges">'+pixels+'</svg>'
  }
  const topicNames={
    daily:['Sehari-hari','Daily life'],trivia:['Trivia','Trivia'],
    geography:['Geografi','Geography'],kpop:['K-pop','K-pop']
  }
  const topicArt={
    daily:'<path fill="#ff8a8e" d="M1 7h2V5h2V3h2V1h2v2h2v2h2v2h2v2H1z"/><path fill="#ffdf92" d="M3 9h10v6H9v-4H7v4H3z"/>',
    trivia:'<path fill="#ffda67" d="M5 1h6v2h2v6h-2v2H5V9H3V3h2z"/><path fill="#fffac7" d="M5 4h2v3H5zM6 12h4v2H6z"/>',
    geography:'<path fill="#62caff" d="M5 1h6v2h2v2h2v6h-2v2h-2v2H5v-2H3v-2H1V5h2V3h2z"/><path fill="#74f5aa" d="M5 1h4v3H7v3H3V3h2zM9 7h4v2h2v2h-2v2h-2v2H9v-4H7V9h2z"/>',
    kpop:'<path fill="#ff91d8" d="M5 3h4V2h5v10h-2v1H9v-3h2V5H7v8H5v1H1v-3h2v-1h2z"/><path fill="#ffe7fb" d="M1 3h1V2h1v1h1v1H3v1H2V4H1z"/>'
  }
  let topic='daily',topics=[],occupied=[],watching=''
  function topicPicker(){
    return '<fieldset class="topics"><legend>'+tr('Pilih topik','Choose a topic')+'</legend>'+
      topics.map(key=>'<button type="button" data-topic="'+key+'" aria-pressed="'+(topic===key)+'">'+
        '<svg aria-hidden="true" viewBox="0 0 16 16" shape-rendering="crispEdges">'+topicArt[key]+'</svg>'+
        tr(...topicNames[key])+'</button>').join('')+'</fieldset>'
  }
  const currentCode=()=>el('code')?.value.trim().toUpperCase()||''
  function paintIcons(){
    const buttons=[...document.querySelectorAll('[data-avatar]')]
    if(!buttons.length)return
    if(occupied.includes(avatar)||avatar<0)avatar=buttons.findIndex((_,i)=>!occupied.includes(i))
    buttons.forEach((b,i)=>{
      b.disabled=occupied.includes(i)
      b.setAttribute('aria-pressed',i===avatar)
      b.title=b.disabled?tr('Sudah dipilih','Taken'):b.getAttribute('aria-label')
    })
  }
  function watchRoom(){
    if(!socket.connected||me||busy)return
    const next=currentCode()
    const value=/^[A-Z]{4}$/.test(next)?next:''
    if(value===watching)return
    watching=value
    occupied=[]
    paintIcons()
    if(el('preview'))el('preview').textContent=''
    function subscribe(retries){
      socket.timeout(3500).emit('watch',{code:value},(error,reply)=>{
        if(value!==watching||!value||!el('code'))return
        if(error&&retries&&socket.connected){subscribe(retries-1);return}
        if(error||!reply.ok)warn(tr(...(errors[reply?.error]||errors.busy)))
      })
    }
    subscribe(2)
  }
  socket.on('availability',data=>{
    if(data.code!==watching||data.code!==currentCode())return
    occupied=data.taken
    paintIcons()
    el('preview').textContent=data.closed?tr('Ruang ditutup','Room closed'):
      tr(...topicNames[data.topic])+' · '+tr('Ikon abu-abu sudah dipilih','Gray icons are taken')
  })
  function picker(){
    return Array.from({length:avatarCount},(_,i)=>{
      const extra=crew[i-colors.length]
      const name=extra?tr(extra[0],extra[1]):tr('Ubur-ubur ','Jellyfish ')+(i+1)
      return '<button type="button" data-avatar="'+i+'" aria-label="'+name+'" title="'+name+'" aria-pressed="'+(i===avatar)+'">'+character(i)+'</button>'
    }).join('')
  }
  function identity(create){
    occupied=[]
    show(badge(create?tr('BUAT RUANG','CREATE ROOM'):tr('GABUNG','JOIN ROOM'))+
      '<h2>'+tr('Siapa namamu?','Who’s playing?')+'</h2><form id="identity">'+
      (create?'':'<input id="code" aria-label="Room code" placeholder="'+tr('Kode 4 huruf','4-letter code')+'" autocapitalize="characters" pattern="[A-Za-z]{4}" value="'+esc(code.slice(0,4))+'" maxlength="4" required>')+
      '<input id="nick" maxlength="16" required autocomplete="off" aria-label="Nickname" placeholder="'+tr('Nama panggilan','Nickname')+'" value="'+esc(draft)+'">'+
      (create?'<div id="topicPicker">'+(topics.length?topicPicker():'')+'</div>':'<div class="soft" aria-live="polite" id="preview"></div>')+
      '<div class="avatars">'+picker()+'</div>'+
      '<p class="soft">'+tr('2–10 pemain · 5 ronde · 10 detik','2–10 players · 5 rounds · 10 seconds')+'</p>'+
      '<button class="primary">'+(create?tr('Buat ruang','Create room'):tr('Gabung','Join room'))+'</button></form>'+action(tr('Kembali','Back'),'home','link'),'identity')
    const submit=document.querySelector('#identity .primary')
    if(!create){
      el('code').oninput=watchRoom
      watchRoom()
    }
    submit.dataset.label=submit.textContent
    syncIdentity()
    el('identity').onsubmit=e=>{
      e.preventDefault()
      draft=el('nick').value.trim()
      send(create?'create':'join',{name:draft,avatar,lang,topic,code:el('code')?.value.trim()},welcome)
    }
  }
  // One phone uses the same views as a room, with an explicit handoff before
  // every turn and a group confirmation before the first answer is shown.
  const roster=[{name:'',avatar:0},{name:'',avatar:4}]
  let pass,pack,startPass,canJudge=false
  const passAI=()=>canJudge&&socket.connected&&navigator.onLine
  const localName=i=>tr('Pemain ','Player ')+(i+1)
  function passStatus(){
    if(!el('passInfo'))return
    const loaded=!!(pack&&startPass)
    el('passStart').disabled=!loaded
    el('passInfo').textContent=!loaded?tr('Menyiapkan soal…','Loading questions…'):
      passAI()?tr('Kamus + OpenAI untuk jawaban baru','Dictionary + OpenAI for new answers'):
        tr('Soal siap · Kamus lokal','Questions ready · Local dictionary')
    el('backup').hidden=loaded
  }
  function passSetup(){
    pass=null
    state=null
    lastScene=''
    round=0
    topics=Object.keys(topicNames)
    avatarCount=colors.length+crew.length
    setLang(lang)
    show(badge(tr('1 HP · 5 ronde · 10 detik','1 PHONE · 5 rounds · 10 seconds'))+
      '<h2>'+tr('Main bergantian','Pass & play')+'</h2>'+
      '<nav><button aria-pressed="'+(lang==='id')+'" data-action="id">Indonesia</button><button aria-pressed="'+(lang==='en')+'" data-action="en">English</button></nav>'+
      '<form id="party">'+topicPicker()+
      '<div class="line"><span>'+tr('Pemain','Players')+' · '+roster.length+'/10</span><span class="soft">'+tr('Ketuk ikon untuk ganti','Tap an icon to change')+'</span></div>'+
      '<div id="roster">'+roster.map((p,i)=>'<div class="seat">'+
        '<button type="button" data-seat="'+i+'" aria-label="'+tr('Pilih karakter ','Change character ')+(i+1)+'">'+character(p.avatar)+'</button>'+
        '<input maxlength="16" autocomplete="off" aria-label="'+localName(i)+'" placeholder="'+localName(i)+'" value="'+esc(p.name)+'">'+
        (roster.length>2?'<button type="button" class="remove" data-remove="'+i+'" aria-label="'+tr('Hapus ','Remove ')+localName(i)+'">×</button>':'')+
      '</div>').join('')+'</div>'+
      (roster.length<10?action(tr('+ Tambah pemain','+ Add player'),'add','secondary'):'')+
      '<p id="err" role="alert"></p><p class="soft" id="passInfo" role="status"></p>'+
      '<button id="passStart" class="primary" disabled>'+tr('Mulai','Start game')+'</button></form>'+
      '<a id="backup" href="/play.html">'+tr('Versi cadangan (Inggris)','English backup')+'</a>'+
      '<a class="link" href="/?lang='+lang+'">'+tr('Kembali','Back')+'</a>','setup')
    el('party').oninput=()=>{
      el('err').textContent=''
      document.querySelectorAll('#roster input').forEach((x,i)=>{roster[i].name=x.value})
    }
    el('party').onsubmit=e=>{
      e.preventDefault()
      if(!pack||!startPass||pass)return
      const group=roster.map((p,i)=>({...p,name:p.name.trim()||localName(i)}))
      const names=new Set(group.map(p=>p.name.normalize('NFKC').toLowerCase()))
      if(names.size!==group.length){el('err').textContent=tr('Nama pemain harus berbeda.','Give everyone a different name.');return}
      pass=startPass(pack[topic],group,lang,topic)
      state=pass.game
      sfx?.stop()
      cue('join')
      handoff()
    }
    passStatus()
    menuMusic()
  }
  function editIcon(i){
    const dialog=document.createElement('dialog')
    dialog.className='pickIcon'
    avatar=roster[i].avatar
    occupied=roster.filter((_,j)=>i!==j).map(p=>p.avatar)
    dialog.innerHTML='<h2>'+esc(roster[i].name.trim()||localName(i))+'</h2><p>'+
      tr('Pilih karakter','Pick a character')+'</p><div class="avatars">'+picker()+'</div>'+
      '<button class="link">'+tr('Batal','Cancel')+'</button>'
    dialog.onclick=e=>{
      const b=e.target.closest('button')
      if(!b||b.disabled)return
      if(b.dataset.avatar!==undefined){
        roster[i].avatar=Number(b.dataset.avatar)
        document.querySelector('[data-seat="'+i+'"]').innerHTML=character(roster[i].avatar)
        cue('join')
      }
      dialog.close()
    }
    dialog.onclose=()=>dialog.remove()
    document.body.append(dialog)
    paintIcons()
    dialog.showModal()
  }
  function handoff(){
    const s=pass.game,p=pass.current()
    round=s.round-1
    if(!p){
      show(headline(s)+'<div class="group together">'+s.players.map(p=>character(p.avatar)).join('')+'</div>'+
        '<h2>'+tr('Semua giliran selesai!','All turns complete!')+'</h2><p>'+tr('Lihat layar bersama.','Gather around the screen.')+'</p>'+
        action(tr('Buka jawaban','Reveal answers'),'reveal'),'ready')
      return
    }
    show(headline(s)+'<div class="big">'+character(p.avatar)+'</div><div class="badge">'+tr('Berikan HP ke','Pass the phone to')+'</div>'+
      '<h2>'+esc(p.name)+'</h2><p>'+tr('Jangan tunjukkan layarmu. Kamu punya 10 detik setelah menekan tombol.','Keep the screen private. Your 10 seconds start when you tap below.')+'</p>'+
      action(tr('Saya siap','I’m ready'),'ready')+
      '<div class="locked">'+tr('Giliran ','Turn ')+(pass.seat()+1)+' / '+s.players.length+'</div>','pass')
  }
  function judgeGuess(data){
    return socket.timeout(6200).emitWithAck('pass:check',data)
  }
  function finishTurn(){
    clearTimeout(passTimeout)
    sfx?.stop()
    const previous=pass.game.players[pass.seat()-1]
    cue(previous.answer?'lock':'miss')
    handoff()
  }
  let passTimeout
  async function submitPass(typed,feedback){
    if(pass.game.phase!=='ask')return
    const reply=await pass.submit(typed,passAI()?judgeGuess:null)
    if(pass.game.phase==='ask')feedback(reply)
    else finishTurn()
  }
  function passAction(b){
    const a=b.dataset.action
    if(a==='id'||a==='en'){lang=a;passSetup()}
    if(b.dataset.seat!==undefined)editIcon(Number(b.dataset.seat))
    if(b.dataset.remove!==undefined){roster.splice(Number(b.dataset.remove),1);passSetup()}
    if(a==='add'){
      const free=Array.from({length:avatarCount},(_,i)=>i).find(i=>!roster.some(p=>p.avatar===i))
      roster.push({name:'',avatar:free})
      passSetup()
      document.querySelector('#roster .seat:last-child input').focus()
    }
    if(a==='ready'&&pass.game.phase==='pass'){
      pass.ready()
      const s=pass.game
      s.ai=passAI()
      setLang(lang)
      prompt(s,pass.current())
      sceneSound(s,pass.current())
      function onDeadline(){
        if(s.phase!=='ask')return
        const remaining=s.deadline-Date.now()
        if(remaining>0){passTimeout=setTimeout(onDeadline,remaining);return}
        pass.expire()
        finishTurn()
      }
      onDeadline()
    }
    if(a==='reveal'&&pass.game.phase==='ready'){
      pass.reveal()
      const s=pass.game
      results(s,true)
      sceneSound(s,s.players.find(p=>p.solo||p.bonus)||s.players.find(p=>p.points)||s.players[0])
    }
    if(a==='next'){
      pass.next()
      sfx?.stop()
      if(pass.game.phase==='final'){
        final(pass.game,true)
        sceneSound(pass.game,pass.game.players[0])
      }else handoff()
    }
    if(a==='rematch'){
      sfx?.stop()
      // The cached cards are still playable while waiting for a fresh pack.
      for(const cards of Object.values(pack)){
        for(let i=cards.length-1;i>0;i--){
          const j=Math.floor(Math.random()*(i+1))
          const old=cards[i]
          cards[i]=cards[j]
          cards[j]=old
        }
      }
      passSetup()
      if(socket.connected)socket.disconnect().connect()
    }
    if(a==='leave')location.assign('/?lang='+lang)
  }
  function openPass(){
    window.addEventListener('offline',passStatus)
    window.addEventListener('online',passStatus)
    passSetup()
    import('./pass.js').then(module=>{startPass=module.startPass;passStatus()})
      .catch(()=>warn(tr('Gagal memuat. Buka versi cadangan.','Load failed. Try the backup.')))
    socket.on('pass:pack',data=>{
      pack=data.decks
      canJudge=data.ai
      passStatus()
      if(!pass)setLang(lang)
    })
    socket.on('disconnect',passStatus)
    socket.on('connect_error',passStatus)
    socket.connect()
  }
  const link=s=>location.origin+'/?room='+s.code+'&lang='+s.lang
  const leave=()=>action(tr('Keluar','Leave room'),'leave','link')
  const waitHost=()=>'<p class="soft">'+tr('Menunggu host…','Waiting for the host…')+'</p>'
  function lobby(s,host){
    const count=s.players.filter(p=>p.online).length
    show(badge(tr('KODE RUANG','ROOM CODE')+' · '+count+'/10')+
      '<div class="invite"><img alt="QR" src="/invite.png?link='+encodeURIComponent(link(s))+'"><div><h2 id="roomcode">'+s.code+'</h2>'+
      action(tr('Salin tautan','Copy link'),'copy','secondary')+'</div></div>'+
      '<p class="soft">'+(s.topic?'<strong class="topicLabel">'+tr(...topicNames[s.topic])+'</strong> · ':'')+tr('5 ronde · 10 detik','5 rounds · 10 seconds')+'</p>'+
      '<div class="crew">'+s.players.map(p=>'<div class="person">'+character(p.avatar)+'<span>'+esc(p.name)+'</span><small>'+
        (!p.online?(host?'<button type="button" data-release="'+p.id+'">'+tr('Lepas','Release')+'</button>':'Offline'):(p.id===s.host?'Host ':'')+(p.id===me?tr('(kamu)','(you)'):''))+'</small></div>').join('')+'</div>'+
      '<p class="soft">'+(s.ai?tr('AI aktif · Jawaban baru diperiksa OpenAI','AI on · OpenAI checks unfamiliar answers'):s.device?tr('Kamus + AI lokal · Penilaian otomatis','Dictionary + local AI · Auto-scoring'):tr('Kamus lokal · Penilaian otomatis','Local dictionary · Auto-scoring'))+'</p>'+
      (host?(count>=2?action(tr('Mulai','Start game'),'start'):'<p>'+tr('Tunggu satu teman lagi…','Waiting for another player…')+'</p>'):waitHost())+leave(),'room')
  }
  const headline=s=>'<div class="hud"><span>'+tr('RONDE ','ROUND ')+s.round+' / 5</span><span>'+s.code+'</span></div>'
  function answerForm(s){
    const input=el('guess'),hint=el('answerHint'),form=el('entry')
    const submit=form.querySelector('button')
    const label=tr('Selam','Dive')
    function clearHint(){
      hint.replaceChildren()
      hint.className=''
      submit.textContent=label
      input.removeAttribute('aria-invalid')
      form.classList.remove('retry','suggest')
    }
    input.oninput=clearHint
    form.onsubmit=e=>{
      e.preventDefault()
      if(!one&&(busy||!socket.connected))return
      const typed=input.value
      if(s.ai||one){
        submit.textContent=tr('Cek…','Checking…')
        input.readOnly=true
      }
      const feedback=reply=>{
        if(input!==el('guess')||state?.turn!==s.turn||typed!==input.value)return
        input.readOnly=false
        clearHint()
        cue(reply.error==='suggest'?'suggest':'retry')
        if(reply.error==='suggest'){
          const correction=document.createElement('strong')
          correction.textContent=reply.suggestion
          const line=document.createElement('div')
          line.append('“'+typed+'” → ',correction)
          hint.append(line,tr('Kirim lagi untuk konfirmasi atau edit.','Submit again to confirm or edit.'))
          input.value=reply.suggestion
          submit.textContent=tr('Kirim','Send')
          form.classList.add('suggest')
        }else{
          hint.textContent=reply.error==='unavailable'?tr('AI tidak tersedia. Coba jawaban umum.','AI unavailable. Try a common answer.'):tr('Belum dikenali. Coba jawaban lain!','Not recognized. Try another answer!')
          input.setAttribute('aria-invalid','true')
          form.classList.add('retry')
          input.select()
        }
        input.focus({preventScroll:true})
      }
      if(one){void submitPass(typed,feedback);return}
      send('answer',{turn:s.turn,text:typed},()=>{
        if(state?.turn===s.turn&&state.phase==='ask'){
          sfx?.stop()
          cue('lock')
        }
      },feedback)
    }
    input.focus({preventScroll:true})
  }
  const bubbles='<div class="bubbles" aria-hidden="true">'+Array.from({length:9},(_,i)=>'<i style="--b:'+i+'"></i>').join('')+'</div>'
  const fish='<svg class="shoal" aria-hidden="true" viewBox="0 0 64 26" shape-rendering="crispEdges"><path fill="currentColor" d="M0 4h3v2h3V4h10v2h3v4h-3v2H6v-2H3v2H0zM27 16h3v2h3v-2h7v2h3v2h-3v2h-7v-2h-3v2h-3zM49 4h3v2h2V4h6v2h3v2h-3v2h-6V8h-2v2h-3z"/></svg>'
  function prompt(s,p){
    const progress=s.players.filter(v=>v.locked).length+' / '+s.players.length+' '+tr('menjawab','locked')
    const view=p.locked?'waiting':'ask'
    if(screenBox.dataset.page===view && el('progress')?.dataset.turn===s.turn){
      el('progress').textContent=progress
      return
    }
    show(headline(s)+'<div class="diveCard">'+
      '<div class="topicTag">'+tr(...(topicNames[s.topic]||topicNames.daily))+'</div>'+
      '<h2 id="question">'+esc(s.question)+'</h2>'+
      '<p>'+tr('Jawaban unik menyelam lebih dalam','Unique answers dive deeper')+'</p></div>'+
      '<div class="lagoon">'+bubbles+fish+'<div class="active">'+character(p.avatar)+'<span class="stats">'+esc(p.name)+' · '+p.score+'</span></div></div>'+
      '<div class="countdown" id="count"><div id="time"><i></i></div><span id="seconds" role="timer"></span></div>'+
      (p.locked?'<p class="good lockedIn">'+tr('Jawaban terkunci!','Answer locked!')+'</p>':
      '<form id="entry" autocomplete="off"><div id="answerHint" role="status" aria-live="polite"></div>'+
      '<input id="guess" enterkeyhint="done" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="48" aria-label="Answer" aria-describedby="answerHint" required placeholder="'+tr('Jawabanmu…','Your answer…')+'"><button class="primary">'+tr('Selam','Dive')+'</button></form>')+
      '<div class="locked" id="progress" data-turn="'+s.turn+'">'+progress+'</div>',view)
    if(!p.locked)answerForm(s)
    const stop=performance.now()+Math.max(0,s.deadline-s.now)
    let previousSecond
    const tick=()=>{
      const ms=Math.max(0,stop-performance.now())
      el('time').firstChild.style.transform='scaleX('+Math.min(1,ms/10000)+')'
      const seconds=Math.ceil(ms/1000)
      if(!p.locked&&seconds!==previousSecond&&seconds>0&&seconds<=3)cue('tick'+seconds)
      previousSecond=seconds
      el('seconds').textContent=seconds+'s'
      el('count').classList.toggle('bad',ms<=3000)
    }
    tick();timer=setInterval(tick,60)
  }
  function descent(s){
    const n=s.players.length
    const swimmers=s.players.map((p,i)=>{
      const unique=p.reason==='unique'
      const depth=unique?(p.solo?95:78):p.reason==='match'?Math.max(12,45-6*(p.frequency||2)):3
      const type=unique?(p.solo?'treasure':'deep'):'shoalMate'
      return '<div class="diver '+type+'" style="--depth:'+depth+'px;--lag:'+(i*45)+'ms">'+
        '<span class="trail"></span>'+character(p.avatar)+(unique?'<i>✦</i>':'')+'</div>'
    }).join('')
    return '<div class="ocean" aria-hidden="true" style="--seats:'+n+'">'+bubbles+
      '<div class="depthLines"></div><div class="lanes">'+swimmers+'</div></div>'
  }
  function results(s,host){
    const status={match:tr('Sama','Match'),timeout:tr('Waktu habis','Time’s up'),invalid:tr('Tidak sesuai','Off topic'),unverified:tr('Tidak terverifikasi','Unverified'),unique:tr('Unik','Unique')}
    const scoring={ai:tr('Dinilai AI','AI scoring'),device:tr('Diperiksa AI lokal + kamus','Checked by local AI + dictionary'),local:tr('Diperiksa kamus lokal','Local dictionary'),fallback:tr('AI tidak tersedia · Pakai kamus','AI unavailable · Dictionary only')}
    const sorted=[...s.players].sort((a,b)=>b.score-a.score)
    show(headline(s)+'<h2>'+esc(s.question)+'</h2>'+descent(s)+'<div class="rows">'+
      sorted.map((p,i)=>'<div class="row '+(p.reason==='unique'?(p.solo?'win rare':'win'):p.reason==='timeout'?'miss':'match')+'" style="--i:'+i+'">'+
        character(p.avatar)+'<div class="details"><small>'+esc(p.name)+' · '+p.score+' '+tr('poin','pts')+'</small>'+esc(p.answer||status.timeout)+
        '<div class="scoreline">'+status[p.reason]+(p.matchedAs?' · '+esc(p.matchedAs):'')+(p.solo?' · Solo +50':'')+(p.bonus?' · '+tr('Beruntun','Streak')+' +50':'')+
        (p.frequency?' · '+p.frequency+'/'+s.players.length:'')+
        '</div></div><span class="pts">+'+p.points+'</span></div>').join('')+'</div>'+
      (s.players.some(p=>p.reason==='unverified')?'<p class="soft">'+tr('Jawaban yang tidak terverifikasi bernilai 0.','Unverified answers get 0.')+'</p>':'')+
      (s.examples?.length?'<p class="soft">Contoh lain · '+s.examples.map(esc).join(', ')+'</p>':'')+
      '<p class="soft">'+scoring[s.mode]+'</p>'+(host?action(s.round===5?tr('Hasil akhir','Final scores'):tr('Ronde berikut','Next round'),'next'):waitHost())+leave(),'reveal')
  }
  function final(s,host){
    const sorted=[...s.players].sort((a,b)=>b.score-a.score)
    const win=sorted[0].score===sorted[1]?.score?tr('Seri!','It’s a tie!'):esc(sorted[0].name)+tr(' menang!',' wins!')
    show(badge(tr('HASIL AKHIR','FINAL SCORES'))+'<h2>'+win+'</h2><div class="rows">'+sorted.map((p,i)=>
      '<div class="row '+(p.score===sorted[0].score?'winner':'')+'" style="--i:'+i+'">'+character(p.avatar)+'<div class="details">'+esc(p.name)+'</div><span class="pts">'+p.score+'</span></div>').join('')+'</div>'+
      (host?action(tr('Main lagi','Rematch'),'rematch'):waitHost())+leave(),'final')
  }
  function render(s){
    const p=s.players.find(x=>x.id===me)
    if(!p)return
    const host=me===s.host
    round=Math.max(0,s.round-1)
    setLang(s.lang)
    if(s.phase==='lobby')lobby(s,host)
    if(s.phase==='ask')prompt(s,p)
    if(s.phase==='judging')show(headline(s)+'<div class="big">'+character(p.avatar)+'</div><h2>'+tr('Memeriksa jawaban…','Checking answers…')+'</h2>','judging')
    if(s.phase==='reveal')results(s,host)
    if(s.phase==='final')final(s,host)
    sceneSound(s,p)
  }
  screenBox.addEventListener('click',async e=>{
    const b=e.target.closest('button')
    if(!b)return
    if(b.disabled)return
    if(!b.closest('form')||b.type==='button')cue('tap')
    if(b.dataset.topic){
      topic=b.dataset.topic
      document.querySelectorAll('[data-topic]').forEach(x=>x.setAttribute('aria-pressed',x===b))
      return
    }
    if(one){passAction(b);return}
    if(b.dataset.release){send('release',{id:b.dataset.release});return}
    if(b.dataset.avatar!==undefined){
      avatar=Number(b.dataset.avatar)
      paintIcons()
      if(watching&&el('code')&&socket.connected){
        const selected=avatar
        socket.emit('hold',{code:watching,avatar},reply=>{
          if(!reply.ok&&el('code')&&avatar===selected)warn(tr(...(errors[reply.error]||errors.busy)))
        })
      }
      return
    }
    const a=b.dataset.action
    if(a==='id'||a==='en'){lang=a;landing()}
    if(a==='home'){code='';history.replaceState(null,'','/');landing();watchRoom()}
    if(a==='create'||a==='join')identity(a==='create')
    if(a==='copy'){
      const url=link(state)
      try{await navigator.clipboard.writeText(url);warn(tr('Tautan disalin','Link copied'))}
      catch{window.prompt(tr('Salin tautan','Copy link'),url)}
    }
    if(a==='leave')send('leave',{},()=>{clearSeat();landing()})
    if(['start','next','rematch'].includes(a))send(a)
  })
  if(one){openPass();return}
  socket.on('features',features=>{
    avatarCount=Math.min(features.avatarCount,colors.length+crew.length)
    const grid=document.querySelector('#identity .avatars')
    topics=(features.topics||[]).filter(key=>Object.hasOwn(topicNames,key))
    if(el('topicPicker')&&topics.length)el('topicPicker').innerHTML=topicPicker()
    if(grid){grid.innerHTML=picker();paintIcons()}
    if(el('code'))watchRoom()
  })
  socket.on('state',s=>{state=s;if(me)render(s)})
  socket.on('connect',()=>{
    warn('')
    syncIdentity()
    const stored=JSON.parse(sessionStorage.getItem(sessionKey)||'null')
    if(stored&&(!code||stored.code===code))send('resume',stored,welcome)
    else if(el('code'))watchRoom()
  })
  socket.on('disconnect',reason=>{
    sfx?.stop()
    busy=false;watching=''
    syncIdentity()
    if(reason==='io server disconnect'){
      clearSeat();landing();warn(tr('Sesi berakhir','Session ended'));socket.connect()
    }else if(me){
      me=null;state=null
      show('<h2>'+tr('Menghubungkan kembali…','Reconnecting…')+'</h2>'+playLink(),'reconnect')
    }
  })
  socket.on('connect_error',()=>warn(tr('Server tidak terhubung.','Server unavailable.')))
  setLang(lang)
  if(code)identity(false)
  else landing()
  socket.connect()
})()
