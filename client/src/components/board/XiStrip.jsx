import PlayerAvatar from './PlayerAvatar'
import { xiSlots } from '../../utils/board'

// Your XI on phones and tablets, where the side panel doesn't fit: one row of 11 slots under the paddle.
// Bought players show their face (the one you just won glows as he drops in); tap the strip to arrange.
function XiStrip({ lineup, playersById, landedId, onArrange, className='' }) {
    const slots=xiSlots(lineup,playersById)
    const placed=slots.filter(s=>s.player).length
    return (
        <button type="button" onClick={onArrange} aria-label={`Your XI: ${placed} of 11 placed. Arrange your XI`}
            className={`bz-card grid w-full cursor-pointer gap-2.5 rounded-[18px] border border-line bg-night-2/70 px-3.5 py-3 text-left font-text text-fg hover:border-white/15 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-fg ${className}`}>
            <span className="flex items-baseline justify-between gap-3">
                <b className="font-num text-xl leading-none font-black uppercase">Your XI</b>
                <span className="text-xs font-semibold text-fg-3">{placed} of 11 placed · <span className="text-fg-2">Arrange →</span></span>
            </span>
            <span className="flex justify-between gap-1" aria-hidden="true">
                {slots.map(slot=>(
                    slot.player
                        ? <span key={slot.position} className={`rounded-full ring-2 ring-[var(--team-p)] ${String(slot.player._id)===String(landedId) ? 'bz-landed' : ''}`}>
                            <PlayerAvatar player={slot.player} className="size-6 !rounded-full text-[10px]! sm:size-9 sm:text-sm!" />
                        </span>
                        : <span key={slot.position} className="grid size-6 place-items-center rounded-full border border-dashed border-white/20 font-num text-[11px] font-extrabold text-fg-3 sm:size-9 sm:text-sm">{slot.position}</span>
                ))}
            </span>
        </button>
    )
}

export default XiStrip
