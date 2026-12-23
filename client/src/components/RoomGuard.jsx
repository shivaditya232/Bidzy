import { useCallback, useEffect, useState, Fragment } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useRoomId } from '../api/room'
import { getRoom, roomHome } from '../api/rooms'
import { isLoggedIn, logout } from '../api/auth'
import { RoomContext } from './roomContext'
import socket, { connectToRoom, onRoomJoined } from '../api/socket'
import PageSkeleton from './ui/PageSkeleton'
import ConnectionNotice from './ui/ConnectionNotice'
import CantReach from './ui/CantReach'

// the loading outline that matches the page being opened
const skeletonFor=(path)=>/\/board$/.test(path) ? 'board' : /\/host$/.test(path) ? 'host' : /\/results$/.test(path) ? 'sheets' : 'cards'

// Where to send people who open a room they aren't in (or one that doesn't exist)
const NO_ROOM_PATH='/lobby'
const NOT_YOURS=[400,403,404] // a broken link, not a member, no such room
const RETRY_MS=5000

// Guards every /rooms/:roomId/... page.
// Asks the server who you are in THIS room (the server is the real check; this just routes you sensibly).
// allowedRole: 'host' | 'team' | undefined (any member)
function RoomGuard({ children, allowedRole }) {
    const roomId=useRoomId()
    const [state,setState]=useState({ roomId:null })
    const [attempt,setAttempt]=useState(0)
    const [trying,setTrying]=useState(false)
    const { pathname }=useLocation()
    const navigate=useNavigate()
    const retry=useCallback(()=>{ setTrying(true); setAttempt(n=>n+1) },[])

    useEffect(()=>{
        if(!isLoggedIn()) return
        let cancelled=false
        let again=null
        getRoom(roomId)
            .then(data=>{ if(!cancelled) setState({ roomId, room:data.room, role:data.me.role, me:data.me }) })
            .catch(err=>{
                if(cancelled) return
                const error=err.response?.status||500
                setState({ roomId, error })
                if(error!==401&&!NOT_YOURS.includes(error)) again=setTimeout(retry,RETRY_MS)
            })
            .finally(()=>{ if(!cancelled) setTrying(false) })
        return ()=>{ cancelled=true; clearTimeout(again) }
    },[roomId,attempt,retry])

    // the room itself (status, settings) re-read in the background. a failed try keeps what we have.
    const refreshRoom=useCallback(()=>getRoom(roomId)
        .then(data=>setState(prev=>prev.roomId===roomId&&prev.room ? {...prev,room:data.room,me:data.me} : prev))
        .catch(err=>{
            // removed from the room, the room deleted, or logged out by a password reset, while this page wasn't listening
            const error=err.response?.status
            if(error===401||NOT_YOURS.includes(error)) setState({roomId,error})
        }),[roomId])

    // follow the room live from every page in it, and keep its status and settings fresh
    const ready=state.roomId===roomId&&Boolean(state.room)
    useEffect(()=>{
        if(!ready) return
        const events=['room-updated','team-updated','auction-started','auction-ended','auction-reset']
        events.forEach(event=>socket.on(event,refreshRoom))
        const stop=onRoomJoined(refreshRoom)
        // the server refused the live connection (not just a lost network): ask again who we are here
        const onRefused=()=>{ if(!socket.active) refreshRoom() }
        socket.on('connect_error',onRefused)
        connectToRoom(roomId)
        return ()=>{
            events.forEach(event=>socket.off(event,refreshRoom))
            stop()
            socket.off('connect_error',onRefused)
        }
    },[ready,roomId,refreshRoom])

    // the host took you out, or deleted the room: back to the lobby with a word about why
    const myId=state.me?.id
    const roomName=state.room?.name
    useEffect(()=>{
        if(!ready) return
        const toLobby=(notice)=>navigate(NO_ROOM_PATH,{replace:true,state:{notice}})
        const onLeft=(event)=>{ if(String(event.memberId)===String(myId)) toLobby(event.byHost ? `The host removed you from ${roomName}` : `You left ${roomName}`) }
        const onDeleted=(event)=>toLobby(`${event.name} was deleted`)
        socket.on('team-left',onLeft)
        socket.on('room-deleted',onDeleted)
        return ()=>{ socket.off('team-left',onLeft); socket.off('room-deleted',onDeleted) }
    },[ready,myId,roomName,navigate])

    if(!isLoggedIn()) return <Navigate to="/login" replace />
    if(state.roomId!==roomId) return <PageSkeleton kind={skeletonFor(pathname)} /> // still loading this room

    if(state.error===401){
        logout()
        return <Navigate to="/login" replace />
    }
    if(NOT_YOURS.includes(state.error)) return <Navigate to={NO_ROOM_PATH} replace />
    // no answer or a server hiccup says nothing about the room: stay here, so the auction is one tap away
    if(state.error) return <CantReach onRetry={retry} trying={trying} />

    // wrong page for your role (e.g. a team opening /host) -> your page in this room
    if(allowedRole && state.role!==allowedRole) return <Navigate to={roomHome(roomId,state.role)} replace />

    // key: switching to another room fully re-mounts the page, so nothing from the old room lingers
    return (
        <RoomContext.Provider value={{ roomId, room:state.room, role:state.role, me:state.me }}>
            <ConnectionNotice />
            <Fragment key={roomId}>{children}</Fragment>
        </RoomContext.Provider>
    )
}

export default RoomGuard
