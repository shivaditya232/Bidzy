import { useSyncExternalStore } from 'react'
import socket from '../api/socket'

const subscribe=(listener)=>{
    socket.on('connect',listener)
    socket.on('disconnect',listener)
    return ()=>{
        socket.off('connect',listener)
        socket.off('disconnect',listener)
    }
}

// true while live events can reach this page
export const useConnection=()=>useSyncExternalStore(subscribe,()=>socket.connected)
