import { teamStyle } from '../../utils/color'

// On a phone the big paddle sits a screen below the player. Once it scrolls out of view, this bar
// slides up from the bottom so you can still bid: a small paddle head, the amount, and the clock
// running down along its top edge. Phones only; on bigger screens the paddle is always in view.
//   show: the big paddle is off screen (and bidding is open)
function BidBar({ show, glow, code, amount, leading, disabled, progress=0, seconds, onBid }) {
    const hurry=typeof seconds==='number'&&seconds<=5
    return (
        <div className={`bz-bidbar min-[621px]:hidden ${show ? 'is-on' : ''}`} style={teamStyle(glow)} inert={!show}>
            <i className={`bz-bidbar-clock ${hurry ? 'bz-hurry' : ''}`} style={{transform:`scaleX(${Math.max(0,Math.min(1,progress))})`}} aria-hidden="true" />
            <button type="button" onClick={onBid} disabled={disabled||leading}
                aria-label={leading ? `You lead at ${amount}` : `Bid ${amount}`}
                className={`bz-bidbar-btn ${leading ? 'is-leading' : ''}`}>
                <span className="bz-bidbar-disc" aria-hidden="true">{code}</span>
                <span className="grid min-w-0 text-left">
                    <small className="text-[10px] font-bold tracking-[.14em] uppercase opacity-75">{leading ? "You're on top" : disabled ? 'Paddle down' : 'Tap to bid'}</small>
                    <b className="font-num text-[26px] leading-none font-black tabular-nums">{amount}</b>
                </span>
                {typeof seconds==='number' && <span className={`bz-bidbar-secs ${hurry ? 'bz-hurry' : ''}`} aria-hidden="true">{seconds}</span>}
            </button>
        </div>
    )
}

export default BidBar
