import { useState } from 'react'
import Popup from '../ui/Popup'
import Button from '../ui/Button'
import { FranchisePicker, CustomTeamFields } from '../TeamPicker'
import { switchTeam } from '../../api/rooms'
import { errorMessage } from '../../api/axios'
import { deriveGlow } from '../../utils/color'
import { teamGlow } from '../../utils/board'

// Change who you are in this room, before the auction starts. The popup takes the new colours as you pick.
//   myTeam: who you are now; otherTeams: everyone else (their franchises are taken)
//   onSwitched(): saved; onStale(): someone else changed something, re-read the teams
function SwitchTeamPopup({ roomId, isIpl, myTeam, otherTeams, franchises, byCode, onSwitched, onStale, onClose }) {
    const [pick,setPick]=useState(myTeam.franchise||null)
    const [teamName,setTeamName]=useState(myTeam.franchise ? '' : myTeam.teamName||'')
    const [color,setColor]=useState(myTeam.franchise ? null : myTeam.color||null)
    const [busy,setBusy]=useState(false)
    const [error,setError]=useState('')

    const taken=new Set(otherTeams.map(t=>t.franchise).filter(Boolean))
    const changed=isIpl ? pick!==myTeam.franchise : teamName.trim()!==myTeam.teamName||color!==myTeam.color
    const ready=changed&&(isIpl ? Boolean(pick)&&!taken.has(pick) : Boolean(teamName.trim()&&color))
    const glow=isIpl&&pick&&byCode[pick] ? byCode[pick].glow : !isIpl&&color ? deriveGlow(color) : teamGlow(myTeam,byCode)

    const save=async()=>{
        setBusy(true)
        setError('')
        try{
            await switchTeam(roomId,isIpl ? {franchise:pick} : {teamName:teamName.trim(),color})
            onSwitched()
            onClose()
        }
        catch(err){
            setError(errorMessage(err))
            setBusy(false)
            onStale()
        }
    }

    return (
        <Popup open onClose={onClose} title={isIpl ? 'Switch franchise' : 'Change your team'} glow={glow} wide>
            <div className="grid gap-4 text-fg">
                {isIpl
                    ? <FranchisePicker franchises={franchises} taken={taken} pick={pick} onPick={code=>{ setPick(code); setError('') }} />
                    : <CustomTeamFields teamName={teamName} onName={name=>{ setTeamName(name); setError('') }}
                        nameError={teamName.trim() ? undefined : 'Name your team'} color={color} onColor={c=>{ setColor(c); setError('') }} />}
                {error && <p role="alert" className="m-0 rounded-xl bg-alert/10 px-3.5 py-2.5 text-sm text-alert">{error}</p>}
                <Button kind={ready ? 'team' : 'primary'} glow={ready ? glow : undefined} className="w-full" disabled={!ready||busy} aria-busy={busy} onClick={save}>
                    {busy ? 'Saving…' : !changed ? 'Pick something new' : isIpl ? `Switch to ${pick}` : 'Save'}
                </Button>
            </div>
        </Popup>
    )
}

export default SwitchTeamPopup
