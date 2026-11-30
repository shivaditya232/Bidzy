import { useSyncExternalStore } from 'react'
import { wake } from '../../api/wake'

// "Waking up the server": shown at the top of any page while a request has been running for 4+ seconds.
// On free hosting the server sleeps when nobody's playing, and the first request wakes it (up to a minute).
function WakeNotice() {
    const waking=useSyncExternalStore(wake.subscribe,wake.isWaking)
    return (
        <div role="status" aria-live="polite" className={`bz-wake ${waking ? 'is-on' : ''}`}>
            {waking && (
                <>
                    <i className="bz-wake-dot" aria-hidden="true" />
                    <span className="min-w-0">
                        <b className="block font-num text-[17px] leading-none font-extrabold tracking-[.04em] uppercase">Waking up the server</b>
                        <small className="block text-xs text-fg-2">Free hosting naps when nobody's playing. Up to a minute, just this once.</small>
                    </span>
                </>
            )}
        </div>
    )
}

export default WakeNotice
