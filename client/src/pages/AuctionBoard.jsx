import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Aura from '../components/ui/Aura'
import Button from '../components/ui/Button'
import Paddle from '../components/ui/Paddle'
import RollingNumber from '../components/ui/RollingNumber'
import BackLink from '../components/ui/BackLink'
import BidBar from '../components/board/BidBar'
import XiStrip from '../components/board/XiStrip'
import Toast from '../components/ui/Toast'
import PageSkeleton from '../components/ui/PageSkeleton'
import CantReach from '../components/ui/CantReach'
import LotCard from '../components/board/LotCard'
import XiPanel from '../components/board/XiPanel'
import TeamTag from '../components/board/TeamTag'
import { UpcomingPopup, TeamsPopup } from '../components/board/BoardPopups'
import SwitchTeamPopup from '../components/board/SwitchTeamPopup'
import ConfirmPopup from '../components/host/ConfirmPopup'
import XiBuilder from '../components/xi/XiBuilder'
import { useRoom } from '../components/roomContext'
import { useFranchises } from '../hooks/useFranchises'
import socket, { onRoomJoined } from '../api/socket'
import { getAuction, placeBid, getPlayers, getTeams, getMyMember } from '../api/auction'
import { getMyLineup, saveLineup, leaveRoom } from '../api/rooms'
import { errorMessage } from '../api/axios'
import { formatMoney } from '../utils/money'
import { teamTag } from '../utils/lobby'
import { teamStyle } from '../utils/color'
import { nextBid, idOf, withBid, placeInFirstOpen, upcomingPlayers, boughtByTeam, teamGlow } from '../utils/board'
import SoundToggle from '../components/ui/SoundToggle'
import { playSound } from '../utils/sound'
import { bidCue, finishCue, tickDue } from '../utils/soundCues'
import { nextOffset, timeLeft } from '../utils/clock'
import { useConnection } from '../hooks/useConnection'

const HAMMER_MS=2800 // how long SOLD / UNSOLD stays up before the next player rolls in

// The auction floor, from a team's seat: your XI on the left, the player on the block in the middle,
// your paddle below. The page glows in your colours; the corner glows in whoever leads.
function AuctionBoard(){
    const { roomId, room, me }=useRoom()
    const navigate=useNavigate()
    const { franchises, byCode }=useFranchises()
    const [data,setData]=useState(null)        // {session, players, teams, mine, lineup, unplaced}
    const [feed,setFeed]=useState([])          // [{key, teamId, amount}] newest first
    const [hammer,setHammer]=useState(null)    // {key, sold, detail} while the gavel is down
    const [landedId,setLandedId]=useState(null)
    const [now,setNow]=useState(()=>Date.now())
    const [popup,setPopup]=useState(null)      // 'upcoming' | 'teams' | 'xi'
    const [saveState,setSaveState]=useState('idle') // the XI builder's 'Saving… / Saved'
    const [toast,setToast]=useState(null)
    const [failed,setFailed]=useState(null)   // why the first load didn't work
    const [announce,setAnnounce]=useState('')
    const toastTimer=useRef(null)
    const saveTimer=useRef(null)
    const saveSeq=useRef(0)
    const leaderRef=useRef('')    // who led before this bid (for the "you're outbid" sound)
    const lastTick=useRef(null)   // {endsAt, second} of the last clock tick
    const paddleRef=useRef(null)
    const clockOffset=useRef(null)   // server clock minus this device's clock
    const lotRef=useRef('')          // the player this board shows, for events that arrive between renders
    const hammerRef=useRef(false)
    const lastBid=useRef(null)       // the newest bid heard live, in case a reload answers with an older price
    const loadSeq=useRef({asked:0,shown:0})
    const pendingLineup=useRef(null) // XI moves not saved yet: a reload must not undo them
    const connected=useConnection()
    const [paddleOff,setPaddleOff]=useState(false) // the big paddle is scrolled out of view: the bid bar takes over
    const homeCountry=room.settings?.rules?.homeCountry||'India'

    const showToast=useCallback((message,tone='bad')=>{
        clearTimeout(toastTimer.current)
        setToast({message,tone})
        toastTimer.current=setTimeout(()=>setToast(null),2600)
    },[])

    // everything the board shows, in one go
    const loadAll=useCallback(async()=>{
        const seq=++loadSeq.current.asked
        const [auction,players,teams,mine,lineup]=await Promise.all([
            getAuction(roomId),getPlayers(roomId),getTeams(roomId),getMyMember(roomId),getMyLineup(roomId)
        ])
        const latest=pendingLineup.current||lineup.lineup
        // two reloads can overlap: an older answer must not replace a newer one
        if(seq<loadSeq.current.shown) return {players,lineup:latest}
        loadSeq.current.shown=seq
        clockOffset.current=nextOffset(clockOffset.current,auction.serverNow,Date.now())
        const session=withBid(auction.populatedSession,lastBid.current)
        lotRef.current=idOf(session?.currentPlayer)
        setData({session,players,teams,mine,lineup:latest,unplaced:lineup.unplaced})
        leaderRef.current=idOf(session?.highestBidder)
        const rows=(auction.recentBids||[]).map(b=>({key:`${idOf(b.team)}-${b.amount}`,teamId:idOf(b.team),amount:b.amount}))
        if(session!==auction.populatedSession) rows.unshift({key:`${idOf(session.highestBidder)}-${session.currentPrice}`,teamId:idOf(session.highestBidder),amount:session.currentPrice})
        setFeed(rows.filter((row,i)=>rows.findIndex(r=>r.key===row.key)===i))
        return {players,lineup:latest}
    },[roomId])

    // after a missed event or a failed reload: keep trying for a few seconds, quietly
    const refresh=useCallback(async()=>{
        for(let attempt=0;attempt<4;attempt++){
            try{ return await loadAll() }
            catch(err){
                if(err.response?.status===401||err.response?.status===403) return null
                await new Promise(done=>setTimeout(done,1500))
            }
        }
        return null // still down: rejoining the room reloads everything
    },[loadAll])

    // you won a player: drop him into the first open slot of your XI
    const placeWon=useCallback(async(playerId,lineup)=>{
        const next=placeInFirstOpen(lineup,playerId)
        if(!next) return
        try{
            const saved=await saveLineup(roomId,next)
            setData(prev=>prev ? {...prev,lineup:saved.lineup,unplaced:saved.unplaced} : prev)
            setLandedId(playerId)
            setTimeout(()=>setLandedId(null),2000)
        }
        catch{ /* e.g. a 5th overseas starter: he stays in "not in your XI" */ }
    },[roomId])

    // the XI builder changed your XI: show it at once, save it a moment later (a burst of moves = one save).
    // only the newest save's answer is used, so a slow reply can't undo a later move.
    const changeLineup=useCallback((next)=>{
        setData(prev=>prev ? {...prev,lineup:next} : prev)
        setSaveState('saving')
        pendingLineup.current=next
        clearTimeout(saveTimer.current)
        const seq=++saveSeq.current
        saveTimer.current=setTimeout(async()=>{
            try{
                const saved=await saveLineup(roomId,next)
                if(seq!==saveSeq.current) return
                pendingLineup.current=null
                setData(prev=>prev ? {...prev,lineup:saved.lineup,unplaced:saved.unplaced} : prev)
                setSaveState('saved')
            }
            catch(err){
                if(seq!==saveSeq.current) return
                pendingLineup.current=null
                setSaveState('error')
                showToast(errorMessage(err))
                // put back what the server has
                try{
                    const fresh=await getMyLineup(roomId)
                    setData(prev=>prev ? {...prev,lineup:fresh.lineup,unplaced:fresh.unplaced} : prev)
                }
                catch{ /* the next reload catches up */ }
            }
        },450)
    },[roomId,showToast])

    // the first load. if it fails, say so and offer another go (joining the room live also reloads)
    const firstLoad=useCallback(()=>{
        setFailed(null)
        loadAll().catch(err=>setFailed(errorMessage(err)))
    },[loadAll])
    useEffect(()=>{
        loadAll().catch(err=>setFailed(errorMessage(err)))
    },[loadAll])

    // live events
    useEffect(()=>{
        const syncClock=(event)=>{ clockOffset.current=nextOffset(clockOffset.current,event.serverNow,Date.now()) }
        const onStarted=(event)=>{ syncClock(event); refresh() }
        const onTeams=()=>refresh() // someone joined, left or switched franchise
        const onEnding=()=>{ showToast('Last player: the host is ending the auction','info'); refresh() }
        const onReset=()=>{ setHammer(null); hammerRef.current=false; refresh() }
        const onBid=(event)=>{
            syncClock(event)
            lastBid.current=event
            // a bid on a player this board isn't showing: it's behind (or SOLD is still up, which reloads by itself)
            if(idOf(event.currentPlayer)!==lotRef.current){
                if(!hammerRef.current) refresh()
                return
            }
            const bidderId=idOf(event.highestBidder)
            playSound(bidCue({bidderId,myId:me.id,previousLeaderId:leaderRef.current}))
            leaderRef.current=bidderId
            setData(prev=>prev ? {...prev,session:{...prev.session,currentPrice:event.currentPrice,highestBidder:event.highestBidder,timerEndsAt:event.timerEndsAt}} : prev)
            // the same bid can arrive twice (live event + a reload that already has it): keep it once
            const key=`${idOf(event.highestBidder)}-${event.currentPrice}`
            setFeed(prev=>prev.some(b=>b.key===key) ? prev : [{key,teamId:idOf(event.highestBidder),amount:event.currentPrice},...prev].slice(0,5))
            setAnnounce(`${event.highestBidderName} bid ${formatMoney(event.currentPrice)}`)
        }
        const onFinished=(event)=>{
            syncClock(event)
            hammerRef.current=true
            const done=event.finishedPlayer
            const sold=done?.status==='sold'
            const mineWon=sold&&String(done.soldTo)===String(me.id)
            playSound(finishCue({status:done?.status,soldTo:done?.soldTo,myId:me.id}))
            leaderRef.current=''
            setHammer({key:done?.id||Date.now(),sold,detail:sold ? `${mineWon ? 'To you' : `To ${done.teamName}`} · ${formatMoney(done.soldPrice)}` : undefined})
            setAnnounce(sold ? `Sold to ${mineWon ? 'you' : done.teamName} for ${formatMoney(done.soldPrice)}` : `${done?.name} unsold`)
            setTimeout(async()=>{
                const fresh=await refresh()
                hammerRef.current=false
                setHammer(null) // after the reload, so the sold player never flashes back as if he were still up
                if(mineWon&&fresh) placeWon(String(done.id),fresh.lineup)
            },HAMMER_MS)
        }
        socket.on('auction-started',onStarted)
        socket.on('bid-placed',onBid)
        socket.on('next-player',onFinished)
        socket.on('auction-ended',onFinished)
        socket.on('auction-reset',onReset)
        socket.on('auction-ending',onEnding)
        const teamEvents=['team-joined','team-left','team-updated']
        teamEvents.forEach(event=>socket.on(event,onTeams))
        const stopJoined=onRoomJoined(refresh)
        return ()=>{
            socket.off('auction-started',onStarted)
            socket.off('bid-placed',onBid)
            socket.off('next-player',onFinished)
            socket.off('auction-ended',onFinished)
            socket.off('auction-reset',onReset)
            socket.off('auction-ending',onEnding)
            teamEvents.forEach(event=>socket.off(event,onTeams))
            stopJoined()
        }
    },[me.id,refresh,placeWon,showToast])

    // the clock: a few times a second is smooth enough for the ring
    useEffect(()=>{
        const tick=setInterval(()=>setNow(Date.now()+(clockOffset.current||0)),200)
        return ()=>{ clearInterval(tick); clearTimeout(toastTimer.current); clearTimeout(saveTimer.current) }
    },[])

    // watch the big paddle: when it leaves the screen, the bid bar slides up
    const hasData=Boolean(data)
    useEffect(()=>{
        // the paddle disc itself, not its panel: half a disc peeking at the bottom edge is hard to tap
        const el=paddleRef.current?.querySelector('.bz-paddle')||paddleRef.current
        if(!el||typeof IntersectionObserver==='undefined') return
        const watch=new IntersectionObserver(([entry])=>setPaddleOff(entry.intersectionRatio<.8),{threshold:[0,.8,1]})
        watch.observe(el)
        return ()=>watch.disconnect()
    },[hasData])

    // the clock ticks out loud in the last 3 seconds (a new bid restarts the count)
    const endsAt=data?.session?.status==='live' ? data.session.timerEndsAt : null
    useEffect(()=>{
        if(!endsAt||hammer) return
        const second=tickDue({msLeft:new Date(endsAt).getTime()-now,endsAt,last:lastTick.current})
        if(second){
            lastTick.current={endsAt,second}
            playSound('tick',second)
        }
    },[now,endsAt,hammer])

    const closePopup=useCallback(()=>setPopup(null),[])
    const openXi=useCallback(()=>setPopup('xi'),[])

    const players=data?.players
    const playersById=useMemo(()=>Object.fromEntries((players||[]).map(p=>[String(p._id),p])),[players])
    const teamsById=useMemo(()=>Object.fromEntries((data?.teams||[]).map(t=>[String(t._id),t])),[data?.teams])
    const squad=useMemo(()=>(players||[]).filter(p=>p.status==='sold'&&idOf(p.soldTo)===String(me.id)),[players,me.id])

    if(!data){
        if(failed) return <CantReach onRetry={firstLoad} />
        return <PageSkeleton kind="board" />
    }

    const { session, teams, mine, lineup }=data
    const myTeam=teamsById[String(me.id)]||{teamName:mine.teamName,franchise:mine.franchise,color:mine.color}
    const myGlow=teamGlow(myTeam,byCode)
    const rules=room.settings?.rules||{}
    const player=session?.currentPlayer&&typeof session.currentPlayer==='object' ? session.currentPlayer : null
    const live=session?.status==='live'&&player
    const ended=!live&&(session?.status==='ended'||room.status==='ended')
    const leaderId=idOf(session?.highestBidder)
    const leader=leaderId ? teamsById[leaderId]||{teamName:session.highestBidder?.teamName} : null
    const iLead=leaderId===String(me.id)
    const amount=live ? nextBid(session.currentPrice,room.settings.increments) : 0
    const timerMs=(room.settings.timerSeconds||15)*1000
    const msLeft=live ? timeLeft(session.timerEndsAt,now,timerMs) : 0
    const tooPoor=amount>mine.purseRemaining
    const canBid=live&&!hammer&&msLeft>0&&!tooPoor&&connected

    const barUp=paddleOff&&Boolean(live)&&!hammer

    const lotIndex=player ? players.findIndex(p=>String(p._id)===String(player._id)) : -1
    const lotPlayer=lotIndex>-1 ? players[lotIndex] : null
    const lotLabel=lotPlayer ? `${lotPlayer.set?.name ? lotPlayer.set.name+' · ' : ''}Lot ${lotIndex+1}` : ''
    const upcoming=upcomingPlayers(players)
    const otherTeams=teams.filter(t=>String(t._id)!==String(me.id))
    const feedRows=feed.map(f=>({...f,team:teamsById[f.teamId]||null}))

    const handleBid=async()=>{
        try{
            await placeBid(roomId,{playerId:String(player._id),amount})
        }
        catch(err){
            showToast(err.response ? errorMessage(err) : "Your bid didn't get through. Check your connection.")
            // refused because this board was behind (409) or offline: catch up
            if(!err.response||err.response.status===409) refresh()
        }
    }

    let hintTitle,hintText
    if(hammer){ hintTitle='Hammer down'; hintText='Next player in a moment.' }
    else if(ended){ hintTitle='Paddle down'; hintText='The auction is over. Your squad is final.' }
    else if(live&&!connected){ hintTitle='Reconnecting…'; hintText="You can bid again as soon as you're back." }
    else if(!live){ hintTitle='Paddle down'; hintText='Bidding opens when the host puts a player up.' }
    else if(iLead){ hintTitle="You're on top"; hintText=`Hold your nerve. If nobody beats ${formatMoney(session.currentPrice)}, he's yours.` }
    else if(tooPoor){ hintTitle='Out of reach'; hintText=`${formatMoney(amount)} is more than your ${formatMoney(mine.purseRemaining)} left.` }
    else{
        const stillNeed=Math.max(0,(rules.squadMin||0)-mine.squadSize-1)
        hintTitle=`Raise to ${formatMoney(amount)}`
        hintText=`Tap your paddle. You'd have ${formatMoney(mine.purseRemaining-amount)} left${stillNeed>0 ? ` for ${stillNeed} more players` : ''}.`
    }

    const pill='grid rounded-xl border border-line bg-night/55 px-3 pt-1.5 pb-[5px] max-[620px]:px-2.5 max-[359px]:px-1.5!'
    const pillLabel='whitespace-nowrap text-[10px] font-bold tracking-[.14em] max-[359px]:tracking-normal text-fg-3 uppercase'
    const pillValue='font-num text-xl leading-[1.05] font-extrabold tabular-nums'

    return (
        <Aura variant="page" glow={myGlow} accent={leader ? teamGlow(leader,byCode).p : undefined}
            className="min-h-screen bg-night font-text text-[15px] text-fg antialiased" style={teamStyle(myGlow)}>
            <div className="bz-rise mx-auto max-w-[1240px] px-4 pt-[18px] pb-28 sm:px-5">
                <header className="mb-5 flex flex-wrap items-center justify-between gap-3.5">
                    <div className="flex min-w-0 items-center gap-3.5">
                        <Link to="/lobby" className="font-num text-[22px] font-black tracking-[.06em] text-fg no-underline">BIDZY</Link>
                        {(session ? session.status==='live' : room.status==='live') && (
                            <span className="inline-flex items-center gap-[7px] rounded-full border border-[#FF4D4D]/50 px-2.5 pt-1 pb-[3px] text-[11px] font-bold tracking-[.14em]">
                                <i className="bz-live-dot size-[7px] rounded-full bg-[#FF4D4D]" aria-hidden="true" />LIVE
                            </span>
                        )}
                        <span className="truncate font-semibold text-fg-2">{room.name}</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5 max-[620px]:w-full max-[620px]:flex-nowrap max-[620px]:justify-between">
                        <div className={`${pill} max-[620px]:hidden`}><small className={pillLabel}>You</small><span className="pt-0.5"><TeamTag team={myTeam} franchisesByCode={byCode} /></span></div>
                        <div className={pill}><small className={pillLabel}>Purse left</small><b className={pillValue}><RollingNumber value={formatMoney(mine.purseRemaining)} /></b></div>
                        <div className={pill}><small className={pillLabel}>Squad</small><b className={pillValue}><RollingNumber value={`${mine.squadSize} / ${rules.squadMax}`} /></b></div>
                        <div className={pill}><small className={pillLabel}>Overseas</small><b className={pillValue}><RollingNumber value={`${mine.overseasCount} / ${rules.overseasMax}`} /></b></div>
                        <SoundToggle className="max-[620px]:px-2.5 max-[359px]:px-1.5!" />
                    </div>
                </header>
                <BackLink to="/lobby" className="-mt-2">Lobby</BackLink>

                <div className="grid items-start gap-5 min-[921px]:grid-cols-[290px_minmax(0,1fr)]">
                    <aside className="hidden rounded-[22px] border border-line bg-night-2/80 p-4 backdrop-blur-md min-[921px]:block">
                        <XiPanel lineup={lineup} playersById={playersById} homeCountry={homeCountry} boughtCount={mine.squadSize} landedId={landedId} onArrange={openXi} />
                    </aside>

                    <main className="min-w-0">
                        {player
                            ? <LotCard key={player._id} player={player} lotLabel={lotLabel} homeCountry={homeCountry} price={session.currentPrice}
                                leader={leader} mine={iLead} feed={feedRows} franchisesByCode={byCode} hammer={hammer} />
                            : (
                                <div className="grid min-h-[400px] place-items-center content-center gap-3 rounded-[26px] border border-white/15 bg-night-2/80 p-6 text-center">
                                    <h1 className="m-0 font-num text-[clamp(40px,6vw,72px)] leading-[.9] font-black uppercase">
                                        {ended ? 'Auction over' : 'Waiting for the host'}
                                    </h1>
                                    <p className="m-0 max-w-[42ch] text-fg-2">
                                        {ended
                                            ? 'The last hammer has fallen. See who ended up where.'
                                            : 'The first player comes up as soon as the host starts the auction. Keep this page open.'}
                                    </p>
                                    {!ended && room.status==='lobby' && (
                                        <div className="mt-2 grid justify-items-center gap-3">
                                            <span className="flex items-center gap-2 text-fg-2">You're <TeamTag team={myTeam} franchisesByCode={byCode} /><b className="text-fg">{myTeam.teamName}</b></span>
                                            <div className="flex flex-wrap items-center justify-center gap-4">
                                                <Button kind="secondary" size="sm" onClick={()=>setPopup('switch')}>{myTeam.franchise ? 'Switch franchise' : 'Change your team'}</Button>
                                                <Button kind="quiet" onClick={()=>setPopup('leave')}>Leave room</Button>
                                            </div>
                                        </div>
                                    )}
                                    {ended && <Button as={Link} to={`/rooms/${roomId}/results`} kind="primary" arrow>See results</Button>}
                                </div>
                            )}

                        <section ref={paddleRef} aria-label="Your paddle"
                            className="mt-[18px] grid items-center gap-[18px] rounded-[22px] border border-line bg-night-2/70 px-[18px] py-4 max-[620px]:justify-items-center max-[620px]:text-center min-[621px]:grid-cols-[minmax(0,1fr)_auto]">
                            <div className="grid gap-1">
                                <b className="font-num text-[26px] leading-none font-black uppercase">{hintTitle}</b>
                                <span className="text-sm text-fg-2">{hintText}</span>
                            </div>
                            <Paddle
                                glow={myGlow}
                                code={teamTag({franchise:myTeam.franchise,teamName:myTeam.teamName})}
                                amount={formatMoney(iLead ? session.currentPrice : amount||player?.basePrice)}
                                onBid={handleBid}
                                disabled={!canBid}
                                leading={iLead&&!hammer}
                                progress={live&&!hammer ? msLeft/timerMs : 0}
                                seconds={live&&!hammer ? Math.ceil(msLeft/1000) : undefined}
                            />
                        </section>

                        <XiStrip lineup={lineup} playersById={playersById} landedId={landedId} onArrange={openXi} className="mt-[18px] min-[921px]:hidden" />
                        <div className="mt-[18px] flex flex-wrap gap-2.5 max-[620px]:grid max-[620px]:grid-cols-2">
                            <Button kind="secondary" size="sm" onClick={()=>setPopup('upcoming')}>Upcoming players <span className="text-fg-3">({upcoming.length})</span></Button>
                            <Button kind="secondary" size="sm" onClick={()=>setPopup('teams')}>Other teams' players</Button>
                        </div>
                    </main>
                </div>
            </div>

            {popup==='upcoming' && <UpcomingPopup onClose={closePopup} players={upcoming} homeCountry={homeCountry} />}
            {popup==='teams' && <TeamsPopup onClose={closePopup} teams={otherTeams} boughtByTeam={boughtByTeam(players)} franchisesByCode={byCode} />}
            {popup==='xi' && (
                <XiBuilder lineup={lineup} squad={squad} homeCountry={homeCountry} glow={myGlow}
                    saveState={saveState} onChange={changeLineup} onClose={closePopup} />
            )}
            {popup==='switch' && room.status==='lobby' && (
                <SwitchTeamPopup roomId={roomId} isIpl={room.type!=='custom'} myTeam={myTeam} otherTeams={otherTeams} franchises={franchises} byCode={byCode}
                    onSwitched={()=>{ showToast('Done. New colours on.','good'); refresh() }} onStale={refresh} onClose={closePopup} />
            )}
            {popup==='leave' && (
                <ConfirmPopup title="Leave this room?" line="Your spot opens up for someone else." confirmLabel="Leave" cancelLabel="Stay" danger
                    onConfirm={async()=>{ await leaveRoom(roomId); navigate('/lobby',{replace:true,state:{notice:`You left ${room.name}`}}) }} onClose={closePopup} />
            )}
            <BidBar show={barUp} glow={myGlow}
                code={teamTag({franchise:myTeam.franchise,teamName:myTeam.teamName})}
                amount={formatMoney(iLead ? session.currentPrice : amount||player?.basePrice)}
                leading={iLead} disabled={!canBid} onBid={handleBid}
                progress={live ? msLeft/timerMs : 0} seconds={live ? Math.ceil(msLeft/1000) : undefined} />
            {toast && <Toast message={toast.message} tone={toast.tone} raised={barUp} />}
            <div className="sr-only" aria-live="assertive">{announce}</div>
        </Aura>
    )
}

export default AuctionBoard
