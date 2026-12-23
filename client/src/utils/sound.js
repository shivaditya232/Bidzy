// The auction room's sounds, made in the browser with Web Audio as they play: no audio files.
// Browsers keep sound off until the user taps or presses a key, so the first tap anywhere turns it on
// (primeSound). Until then, and while muted, playSound does nothing.

const STORE_KEY='bidzy-sound'

let ctx=null
let master=null
let noise=null
let primed=false
let mutedNow=null   // read from storage on first use

const isMuted=()=>{
    try{ return localStorage.getItem(STORE_KEY)==='off' }
    catch{ return false }
}
export const soundMuted=()=>{
    if(mutedNow===null) mutedNow=isMuted()
    return mutedNow
}
const setMuted=(muted)=>{
    try{ localStorage.setItem(STORE_KEY,muted ? 'off' : 'on') }
    catch{ /* private window: the choice lasts for this page only */ }
    mutedNow=muted
}

const unlock=()=>{
    const AudioCtx=window.AudioContext||window.webkitAudioContext
    if(!AudioCtx) return
    if(!ctx){
        ctx=new AudioCtx()
        master=ctx.createGain()
        master.gain.value=.8
        master.connect(ctx.destination)
        // one second of white noise: the wood of the paddle and gavel, and the crowd
        noise=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate)
        const d=noise.getChannelData(0)
        for(let i=0;i<d.length;i++) d[i]=Math.random()*2-1
    }
    if(ctx.state!=='running') ctx.resume().catch(()=>{})
}

// call once a room page is open: the first tap or key press turns sound on.
// a finger only counts once it lifts (pointerup/touchend); pointerdown counts for a mouse. the listeners stay on,
// because a phone can also stop the sound later (a call, a locked screen): the next tap brings it back
export const primeSound=()=>{
    if(primed) return
    primed=true
    const wake=()=>{ if(ctx?.state!=='running') unlock() }
    for(const event of ['pointerdown','pointerup','touchend','click','keydown']) window.addEventListener(event,wake,{capture:true,passive:true})
}

// ---------- the building blocks ----------
const env=(g,t,peak,attack,decay)=>{
    g.gain.setValueAtTime(.0001,t)
    g.gain.exponentialRampToValueAtTime(peak,t+attack)
    g.gain.exponentialRampToValueAtTime(.0001,t+attack+decay)
}
const tone=(type,f1,f2,t,peak,attack,decay)=>{
    const o=ctx.createOscillator()
    const g=ctx.createGain()
    o.type=type
    o.frequency.setValueAtTime(f1,t)
    if(f2) o.frequency.exponentialRampToValueAtTime(f2,t+attack+decay)
    env(g,t,peak,attack,decay)
    o.connect(g).connect(master)
    o.start(t)
    o.stop(t+attack+decay+.05)
}
const burst=(t,{type='bandpass',freq=1500,q=4,peak=.3,attack=.002,decay=.04,dur}={})=>{
    const s=ctx.createBufferSource()
    const f=ctx.createBiquadFilter()
    const g=ctx.createGain()
    s.buffer=noise
    f.type=type
    f.frequency.value=freq
    f.Q.value=q
    env(g,t,peak,attack,decay)
    s.connect(f).connect(g).connect(master)
    s.start(t,Math.random()*.5)
    s.stop(t+(dur||attack+decay)+.05)
}

// a paddle going up: a short wooden knock
const tock=(t,bright,peak)=>{
    burst(t,{freq:bright,q:6,peak,decay:.03})
    tone('sine',190,85,t,peak*1.4,.003,.07)
}
// the gavel: a heavy wooden thump with a little ring
const knock=(t,peak)=>{
    tone('sine',150,55,t,peak,.002,.16)
    burst(t,{freq:850,q:2.5,peak:peak*.55,decay:.05})
    tone('triangle',330,300,t,peak*.12,.002,.3)
}
// the room: a swell of noise and a scatter of claps
const crowd=(t,size)=>{
    burst(t,{freq:1100,q:.6,peak:.16*size,attack:.35,decay:1.6,dur:2.2})
    for(let i=0;i<46*size;i++){
        const at=t+.05+Math.random()*1.9*Math.min(1,.6+size*.4)
        burst(at,{type:'highpass',freq:1400+Math.random()*900,q:1,peak:(.05+Math.random()*.1)*size,decay:.025+Math.random()*.02})
    }
}
const gavel=(t)=>{
    knock(t,.5)
    knock(t+.3,.55)
    knock(t+.62,.85)
}

const SOUNDS={
    rival:(t)=>tock(t,1350,.28),
    mine:(t)=>{
        tock(t,1900,.34)
        tone('triangle',880,0,t+.05,.1,.005,.09)
        tone('triangle',1320,0,t+.12,.1,.005,.14)
    },
    outbid:(t)=>{
        tock(t,1350,.24)
        tone('triangle',660,0,t+.08,.13,.01,.13)
        tone('triangle',494,0,t+.24,.13,.01,.2)
    },
    // second: 3, 2, 1 — a little higher each time
    tick:(t,second=3)=>{
        const step=Math.max(0,3-second)
        tone('square',1000+step*180,0,t,.05,.001,.035)
        tone('sine',2000+step*360,0,t,.06,.001,.05)
    },
    sold:(t)=>{
        gavel(t)
        crowd(t+.72,.8)
    },
    won:(t)=>{
        gavel(t)
        crowd(t+.72,1.25)
        ;[1047,1319,1568,2093].forEach((f,i)=>tone('sine',f,0,t+.75+i*.09,.09,.01,.9))
    },
    unsold:(t)=>{
        knock(t,.32)
        tone('sine',392,0,t+.18,.09,.04,.45)
        tone('sine',311,0,t+.55,.09,.04,.7)
    },
    // the little "on" blip when you unmute
    on:(t)=>tone('triangle',880,0,t,.07,.005,.08)
}

// play a sound by name (see soundCues.js); quietly does nothing when muted or before the first tap
export const playSound=(name,arg)=>{
    if(soundMuted()||!ctx||ctx.state!=='running'||!SOUNDS[name]) return
    try{ SOUNDS[name](ctx.currentTime+.01,arg) }
    catch{ /* a sound must never break the room */ }
}

// the mute toggle: unmuting is itself a tap, so it also turns sound on
export const toggleSound=()=>{
    setMuted(!soundMuted())
    if(!mutedNow){
        unlock()
        // resume() is async: blip once the context is running
        if(ctx) ctx.resume().then(()=>playSound('on')).catch(()=>{})
    }
    return !mutedNow
}
