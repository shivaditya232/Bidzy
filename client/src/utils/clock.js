// The auction runs on the server's clock. A phone or laptop clock can be wrong by seconds or minutes,
// so we work out how far off it is and correct for it. Pure, so it can be tested without a browser.

const JUMP_MS=2000 // a bigger change than this means the device's own clock was changed

// every message from the server carries its time (serverNow). it's always a little old by the time it arrives,
// so the sample with the largest offset travelled fastest and is the most accurate: keep that one.
//   offset: what we have so far (null = nothing yet). returns what to add to Date.now()
export const nextOffset=(offset,serverNow,deviceNow)=>{
    if(typeof serverNow!=='number'||!Number.isFinite(serverNow)) return offset??0
    const sample=serverNow-deviceNow
    if(offset===null||offset===undefined) return sample
    if(Math.abs(sample-offset)>JUMP_MS) return sample
    return Math.max(offset,sample)
}

// time left on the clock, never below 0 and never above a full timer
// (the next player's clock is set a few seconds long, to cover the SOLD moment)
export const timeLeft=(timerEndsAt,now,timerMs)=>{
    if(!timerEndsAt) return 0
    return Math.min(timerMs,Math.max(0,new Date(timerEndsAt).getTime()-now))
}
