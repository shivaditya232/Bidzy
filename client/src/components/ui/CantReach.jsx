import Aura from './Aura'
import Button from './Button'

// Instead of a page when the server can't be reached: says so, stays put, and tries again on tap
// (the page also retries by itself every few seconds).
function CantReach({ onRetry, trying=false }) {
    return (
        <Aura variant="page" className="grid min-h-screen place-items-center bg-night px-4 font-text text-[15px] text-fg antialiased">
            <main className="bz-rise grid max-w-[46ch] justify-items-center gap-3 text-center">
                <span className="font-num text-[22px] font-black tracking-[.06em]">BIDZY</span>
                <h1 className="m-0 font-num text-[clamp(44px,8vw,84px)] leading-[.88] font-black uppercase [text-wrap:balance]">Lost the signal</h1>
                <p className="m-0 text-base text-fg-2" role="status">We can't reach Bidzy right now. Check your internet; everything in your room is saved.</p>
                <Button kind="primary" className="mt-3" onClick={onRetry} disabled={trying}>{trying ? 'Trying…' : 'Try again'}</Button>
            </main>
        </Aura>
    )
}

export default CantReach
