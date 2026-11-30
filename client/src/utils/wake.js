// Free hosting puts the Bidzy server to sleep after ~15 idle minutes; the first request then takes up to a minute.
// This keeps count of requests that are taking long, so the app can say "waking up" instead of looking frozen.
// Pure (timers are passed in), so it can be tested without a browser. api/wake.js wires it to the real app.

export const SLOW_MS=4000 // a request still running after this long probably woke the server

export const createWakeTracker=({ slowMs=SLOW_MS, setTimer=setTimeout, clearTimer=clearTimeout }={})=>{
    let slowRequests=0
    let waking=false
    const listeners=new Set()
    const setWaking=(next)=>{
        if(next===waking) return
        waking=next
        listeners.forEach(listener=>listener())
    }
    return {
        isWaking:()=>waking,
        subscribe:(listener)=>{
            listeners.add(listener)
            return ()=>listeners.delete(listener)
        },
        // call when a request starts; call the function it returns when that request ends (either way)
        track:()=>{
            let slow=false
            let ended=false
            const timer=setTimer(()=>{
                slow=true
                slowRequests++
                setWaking(true)
            },slowMs)
            return ()=>{
                if(ended) return
                ended=true
                clearTimer(timer)
                if(slow){
                    slowRequests--
                    if(slowRequests===0) setWaking(false)
                }
            }
        }
    }
}
