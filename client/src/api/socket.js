import {io} from "socket.io-client"
import { API_URL } from './config'

// don't connect on import: we need a token first.
// auth is a function so it reads the CURRENT token every time it (re)connects.
const socket=io(API_URL,{
    autoConnect:false,
    auth:(cb)=>cb({token:localStorage.getItem('token')})
})

// the room this tab is following. module state = per tab, so two tabs can follow two rooms.
let currentRoomId=null
const joinedListeners=new Set()

const joinCurrentRoom=()=>{
    const roomId=currentRoomId
    if(!roomId) return
    socket.emit('join-room',roomId,(res)=>{
        if(!res?.ok){
            console.warn('Could not join room:',res?.message)
            return
        }
        // events sent before this moment never reached us, so pages re-read what they show
        if(roomId===currentRoomId) joinedListeners.forEach(listener=>listener())
    })
}

// called every time the room's live events start (again): the first join and after every dropped connection.
// returns a function that stops listening.
export const onRoomJoined=(listener)=>{
    joinedListeners.add(listener)
    return ()=>joinedListeners.delete(listener)
}

// the server forgets which room a socket was in when the connection drops,
// so join the room again on every (re)connect
socket.on('connect',joinCurrentRoom)

// socket.io retries by itself when the network drops, but not when the server itself hangs up or refuses
const RETRY_MS=3000
const retrySoon=()=>setTimeout(()=>{ if(currentRoomId&&!socket.connected) socket.connect() },RETRY_MS)

socket.on('disconnect',(reason)=>{
    if(reason==='io server disconnect') retrySoon()
})

socket.on('connect_error',(err)=>{
    console.warn('Socket connection refused:',err.message)
    // "Server error" = the database was busy for a moment. a bad token won't get better by retrying.
    if(!socket.active&&err.message==='Server error') retrySoon()
})

// a phone that was locked can hold a connection that's already dead and not know it yet:
// rejoin when the page is looked at again, which also re-reads everything
if(typeof document!=='undefined'){
    document.addEventListener('visibilitychange',()=>{
        if(document.visibilityState==='visible'&&socket.connected) joinCurrentRoom()
    })
}

// RoomGuard calls this with the roomId from the URL.
// connects if needed, otherwise just (re)joins (the server leaves the old room for us).
export const connectToRoom=(roomId)=>{
    currentRoomId=roomId
    if(socket.connected){
        joinCurrentRoom()
    }
    else{
        socket.connect()
    }
}

// call on login/logout so the next connection uses the new user's token
export const resetSocket=()=>{
    currentRoomId=null
    socket.disconnect()
}

export default socket
