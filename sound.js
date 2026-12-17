// Original mono instruments. Render each short phrase once, then reuse its buffer.
export const rate=24000
const tau=2*Math.PI
const pitch=midi=>440*2**((midi-69)/12)

export function synthesize(cue){
  const voices=[]
  let length=0
  function add(at,duration,sample){
    const start=Math.round(at*rate),size=Math.round(duration*rate)
    length=Math.max(length,start+size)
    voices.push({start,size,sample})
  }

  // A rounded pluck with a short, glassy overtone and a quiet octave.
  function bell(at,note,volume=.16,duration=.48){
    const step=tau*pitch(note)/rate
    add(at,duration,(i,x)=>{
      const a=i*step,tail=(1-x)**4
      const tone=Math.sin(a)+.16*Math.sin(2*a)+.29*tail*Math.sin(3.01*a)
      return volume*Math.min(1,i/96)*tail*tone
    })
  }
  // A short pitch glide makes a water drop. Falling glides sound more hollow.
  function drop(at,start,end,volume=.13,duration=.13){
    add(at,duration,(i,x)=>{
      const phase=tau*i/rate*(start+(end-start)*x/2)
      return volume*Math.min(1,i/65)*(1-x)**2*Math.sin(phase)
    })
  }
  // Two low-pass filters at different speeds leave a soft band of water noise.
  function wash(at,duration,volume){
    let seed=17,low=0,high=0
    add(at,duration,(_,x)=>{
      seed=(Math.imul(1664525,seed)+1013904223)>>>0
      const noise=seed/2147483648-1
      low+=.025*(noise-low)
      high+=(.2-.12*x)*(noise-high)
      return volume*Math.min(1,20*x)*(1-x)**2*(high-low)
    })
  }
  function phrase(at,beat,notes,level=.15,duration=beat*3+.18){
    notes.forEach((note,i)=>{
      if(note)bell(at+i*beat,note,level,duration)
    })
  }

  switch(cue){
    case 'menu':{
      // Eight bars at 96 BPM. The two jellyfish trade short marimba phrases.
      const bars=[
        [50,57,66, [74,0,78,81,0,78,76,0]],
        [47,54,62, [71,0,0,74,0,69,0,0]],
        [43,50,59, [67,0,71,74,0,78,76,0]],
        [45,52,61, [73,0,0,76,0,0,69,0]],
        [50,57,66, [74,0,78,81,0,83,81,0]],
        [47,54,62, [78,0,76,74,0,71,0,0]],
        [43,50,59, [74,0,71,0,69,0,67,0]],
        [45,52,61, [69,0,73,76,0,0,81,0]]
      ]
      const beat=.625
      bars.forEach(([bass,fifth,third,melody],i)=>{
        const at=4*i*beat
        bell(at,bass,.092,1.4)
        bell(at+2*beat,fifth,.068,1.05)
        for(const offset of [1,2.5]){
          bell(at+offset*beat,third,.044,.49)
          bell(at+offset*beat,fifth+12,.032,.52)
        }
        phrase(at,beat/2,melody,.082,beat)
        if(i%2){
          drop(at+1.48,350,720,.042,.12)
          drop(at+1.63,510,1090,.03,.09)
        }else wash(at,2.4,.033)
      })
      break
    }
    case 'tap':
      drop(0,520,1110,.105,.09)
      break
    case 'join':
      drop(0,290,780)
      phrase(.05,.095,[74,81])
      break
    case 'round':
      // A quiet seven-second phrase leaves the last three seconds to the clock.
      wash(0,1.5,.17)
      drop(0,485,95,.18,.35)
      phrase(.06,.13,[81,76,74])
      bell(.4,74,.042,1.25)
      wash(.3,6.6,.056)
      phrase(.65,.75,[50,57,62,57,55,62,66,64],.049,1.05)
      phrase(1.02,.375,[69,0,74,76,0,0,69,0,71,0,0,78,76,0,74],.033,.7)
      drop(2.51,340,710,.047)
      drop(2.63,610,1080,.035)
      drop(4.83,370,920,.039)
      break
    case 'tick3':case 'tick2':case 'tick1':{
      const note={tick3:74,tick2:78,tick1:81}[cue]
      bell(0,note,.14,.2)
      drop(0,310,110,.11,.08)
      break
    }
    case 'suggest':
      phrase(0,.085,[71,76],.1)
      break
    case 'retry':
      drop(0,390,170,.14,.17)
      drop(.095,275,132,.12,.16)
      break
    case 'lock':
      wash(0,.46,.19)
      drop(0,560,92,.22,.26)
      drop(.07,335,850,.15)
      drop(.15,560,1180,.1)
      break
    case 'miss':
      drop(0,235,90,.17,.48)
      wash(0,.58,.1)
      break
    case 'match':
      // Two notes bounce off one another at the surface.
      drop(0,395,150,.19,.24)
      drop(.12,325,125,.17,.23)
      phrase(.22,.13,[66,62],.11)
      break
    case 'unique':case 'solo':case 'streak':
      wash(0,.65,.14)
      drop(0,350,97,.14,.32)
      drop(.11,340,820,.1)
      phrase(.24,.125,[62,69,74,78])
      bell(.74,81,.18,.92)
      if(cue!=='unique'){
        bell(.74,62,.17,.92)
        phrase(.83,.082,cue==='solo'?[78,81,85,88,90]:[81,86,81,86],.105)
      }
      break
    case 'tie':
      phrase(0,.16,[69,74,0,69,76,74])
      bell(.8,66,.13,.85)
      break
    case 'victory':
      phrase(0,.125,[62,66,69,74,0,78,76,0,81,0,78,81,86])
      phrase(0,.25,[50,57,62,59,55,57,50],.14)
      bell(1.5,78,.12,1.05)
      bell(1.5,81,.1,1.05)
      drop(1.75,520,1350,.08)
      drop(1.85,730,1660,.05)
      break
    default:throw Error('Unknown sound')
  }

  const samples=new Float32Array(length)
  for(const {start,size,sample} of voices){
    for(let i=0;i<size;i++)samples[start+i]+=sample(i,i/size)
  }
  return samples
}

export function createSound(onRunning=()=>{}){
  let context,menuSource,loadingMenu=false,wantMenu=false
  const buffers=new Map(),playing=new Map()
  function cache(cue,data){
    const buffer=context.createBuffer(1,data.length,rate)
    buffer.getChannelData(0).set(data)
    buffers.set(cue,buffer)
  }
  function bufferFor(cue){
    if(!buffers.has(cue))cache(cue,synthesize(cue))
    return buffers.get(cue)
  }
  function unlock(earlyContext){
    try{
      if(!context){
        context=earlyContext||new AudioContext()
        // Re-evaluate the current screen when the browser grants playback.
        context.onstatechange=()=>{if(context.state==='running')onRunning()}
        // Prepare the round cue while players are still setting up the room.
        const prepare=()=>{try{bufferFor('round')}catch{}}
        if(window.requestIdleCallback)window.requestIdleCallback(prepare)
        else setTimeout(prepare,150)
      }
      if(context.state!=='running')context.resume().catch(()=>{})
    }catch{} // Gameplay also works without an audio device.
  }
  // Render the longer loop off the UI thread. A delayed result can only start
  // if we are still on a menu and the player hasn't muted or hidden the tab.
  function prepareMenu(){
    if(loadingMenu)return
    loadingMenu=true
    const ready=data=>{
      loadingMenu=false
      try{
        cache('menu',data)
        if(wantMenu)play('menu')
      }catch{}
    }
    const fallback=()=>ready(synthesize('menu'))
    try{
      const worker=new Worker('/music.js',{type:'module'})
      worker.onmessage=e=>{worker.terminate();ready(e.data)}
      worker.onerror=()=>{worker.terminate();fallback()}
    }catch{fallback()}
  }
  function play(cue){
    // Never queue old round sounds while autoplay is blocked.
    if(context?.state!=='running'||document.hidden)return
    try{
      if(cue==='menu'){
        wantMenu=true
        if(menuSource)return
        if(!buffers.has(cue)){prepareMenu();return}
      }
      const source=context.createBufferSource(),gain=context.createGain()
      source.buffer=bufferFor(cue)
      source.loop=cue==='menu'
      source.connect(gain).connect(context.destination)
      source.onended=()=>playing.delete(source)
      source.start()
      playing.set(source,gain)
      if(source.loop)menuSource=source
    }catch{} // Never block a submission if the audio device disappears.
  }
  function stop({keepMenu=false}={}){
    if(!keepMenu){wantMenu=false;menuSource=null}
    if(!playing.size)return
    const now=context.currentTime
    for(const [source,gain] of playing){
      if(keepMenu&&source.loop)continue
      const fade=source.loop ? .025 : .005
      gain.gain.setTargetAtTime(0,now,fade)
      source.stop(now+fade*6)
      playing.delete(source)
    }
  }
  return {unlock,play,stop}
}
