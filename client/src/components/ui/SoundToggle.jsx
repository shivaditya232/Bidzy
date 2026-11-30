import { useEffect, useState } from 'react'
import { primeSound, soundMuted, toggleSound } from '../../utils/sound'

// The "Sound" pill in a room's header: tap to mute or unmute every sound in the room.
// The choice is remembered on this device. Mounting it also arms "first tap turns sound on".
function SoundToggle({ className='' }) {
    const [on,setOn]=useState(()=>!soundMuted())
    const [ping,setPing]=useState(0)

    useEffect(()=>{ primeSound() },[])

    const flip=()=>{
        const next=toggleSound()
        setOn(next)
        if(next) setPing(p=>p+1)
    }

    return (
        <button type="button" onClick={flip} aria-pressed={on} aria-label={on ? 'Sound on. Tap to mute.' : 'Sound off. Tap to turn it on.'}
            className={`bz-snd grid cursor-pointer rounded-xl border border-line bg-night/55 px-3 pt-1.5 pb-[5px] text-left font-text text-fg transition-colors hover:border-floodlight/40 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-fg ${className}`}>
            <small className="text-[10px] font-bold tracking-[.14em] text-fg-3 uppercase">Sound</small>
            <span className="flex items-center gap-[7px] pt-0.5">
                <svg key={ping} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
                    className={`size-5 ${ping ? 'bz-snd-ping' : ''}`} aria-hidden="true">
                    <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" stroke="none" />
                    <g className="bz-snd-waves"><path d="M16 9.5a3.5 3.5 0 0 1 0 5" /><path d="M18.5 7a7 7 0 0 1 0 10" /></g>
                    <path className="bz-snd-slash" d="M16 9l5 6M21 9l-5 6" />
                </svg>
                <b className={`font-num text-xl leading-[1.05] font-extrabold ${on ? '' : 'text-fg-3'}`}>{on ? 'On' : 'Off'}</b>
            </span>
        </button>
    )
}

export default SoundToggle
