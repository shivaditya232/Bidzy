import { useEffect, useState } from 'react'
import { useConnection } from '../../hooks/useConnection'

const GRACE_MS=1500 // a blip shorter than this isn't worth a message

// "Reconnecting": shown at the top of every room page while live events can't reach it.
function ConnectionNotice() {
    const connected=useConnection()
    const [late,setLate]=useState(false)

    useEffect(()=>{
        if(connected) return
        const timer=setTimeout(()=>setLate(true),GRACE_MS)
        return ()=>{ clearTimeout(timer); setLate(false) }
    },[connected])

    const show=!connected&&late
    return (
        <div role="status" aria-live="polite" className={`bz-wake z-[61]! ${show ? 'is-on' : ''}`}>
            {show && (
                <>
                    <i className="bz-wake-dot" aria-hidden="true" />
                    <span className="min-w-0">
                        <b className="block font-num text-[17px] leading-none font-extrabold tracking-[.04em] uppercase">Reconnecting…</b>
                        <small className="block text-xs text-fg-2">You're offline. What you see may be out of date.</small>
                    </span>
                </>
            )}
        </div>
    )
}

export default ConnectionNotice
