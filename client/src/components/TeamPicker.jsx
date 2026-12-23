import Field from './ui/Field'
import { CUSTOM_COLOURS, teamStyle } from '../utils/color'

// Pick who you are in a room (joining it, or switching later).
// An IPL room: the 10 franchises, taken ones greyed out.
export function FranchisePicker({ franchises, taken, pick, onPick }) {
    const name=franchises.find(f=>f.code===pick)?.name
    return (
        <div className="grid gap-2">
            <span id="join-franchise-label" className="text-sm font-semibold">Pick your franchise</span>
            <div role="radiogroup" aria-labelledby="join-franchise-label" className="grid grid-cols-4 gap-2 sm:grid-cols-5">
                {franchises.map(f=>{
                    const isTaken=taken.has(f.code)
                    return (
                        <button
                            key={f.code}
                            type="button"
                            role="radio"
                            aria-checked={pick===f.code}
                            aria-label={isTaken ? `${f.name}, taken` : f.name}
                            disabled={isTaken}
                            onClick={()=>onPick(f.code)}
                            style={{...teamStyle(f.glow),'--bz-edge':'4px'}}
                            className={`bz-team-chip grid aspect-square cursor-pointer place-items-center rounded-xl border-0 font-num text-[clamp(15px,4vw,19px)] font-black tracking-[.03em]
                                transition-transform duration-150 ease-bidzy focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-fg
                                disabled:cursor-not-allowed disabled:brightness-[.45] disabled:grayscale
                                ${pick===f.code ? 'outline-3 outline-offset-2 outline-white' : 'enabled:hover:-translate-y-0.5'}`}
                        >
                            <span className="relative">{f.code}</span>
                            {isTaken && <span className="absolute bottom-[7px] font-text text-[9px] font-bold tracking-[.12em] text-white/85">TAKEN</span>}
                        </button>
                    )
                })}
            </div>
            <p className="m-0 min-h-[22px] text-[15px] text-fg-2">
                {pick ? <>You'll be <b className="text-fg">{name}</b>.</> : taken.size===0 ? 'All 10 are free.' : `${taken.size} ${taken.size===1 ? 'franchise is' : 'franchises are'} taken.`}
            </p>
        </div>
    )
}

// A custom room: your own name and colour.
export function CustomTeamFields({ teamName, onName, onNameBlur, nameError, color, onColor, colorError }) {
    return (
        <>
            <Field id="join-team-name" label="Team name" value={teamName} maxLength={40} autoComplete="off" placeholder="Lane 4 Lions"
                onChange={e=>onName(e.target.value)} onBlur={onNameBlur} error={nameError} />
            <div className="grid gap-2">
                <span id="join-colour-label" className="text-sm font-semibold">Team colour</span>
                <div role="radiogroup" aria-labelledby="join-colour-label" className="grid grid-cols-6 gap-2">
                    {CUSTOM_COLOURS.map(c=>(
                        <button
                            key={c}
                            type="button"
                            role="radio"
                            aria-checked={color===c}
                            aria-label={`Colour ${c}`}
                            onClick={()=>onColor(c)}
                            style={{background:c}}
                            className={`aspect-square cursor-pointer rounded-full border-0 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-fg
                                ${color===c ? 'outline-3 outline-offset-2 outline-white' : ''}`}
                        />
                    ))}
                </div>
                {colorError && <span className="text-[13px] text-alert">{colorError}</span>}
            </div>
        </>
    )
}
