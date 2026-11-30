// Which sound goes with which moment. Pure, so it can be tested without a browser (the sounds are in sound.js).

// a bid landed: was it yours, did it knock you off the top, or is it someone else's?
//   myId: your membership id (null on the host screen, so every bid is a rival's)
export const bidCue=({bidderId,myId,previousLeaderId})=>{
    if(myId&&String(bidderId)===String(myId)) return 'mine'
    if(myId&&previousLeaderId&&String(previousLeaderId)===String(myId)) return 'outbid'
    return 'rival'
}

// the hammer came down
export const finishCue=({status,soldTo,myId})=>{
    if(status!=='sold') return 'unsold'
    return myId&&String(soldTo)===String(myId) ? 'won' : 'sold'
}

export const TICK_FROM=3 // the clock ticks in the last 3 seconds

// the clock: which second to tick now (3, 2, 1), or null.
// one tick per second; a bid resets the timer (a new endsAt), so the count starts again.
//   last: {endsAt, second} of the last tick
export const tickDue=({msLeft,endsAt,last})=>{
    if(!endsAt||msLeft<=0) return null
    const second=Math.ceil(msLeft/1000)
    if(second>TICK_FROM) return null
    if(last&&last.endsAt===endsAt&&last.second<=second) return null
    return second
}
