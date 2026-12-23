import { cleanCode } from './lobby.js'

// Invite links: <site>/join/HB4C9X opens the join popup with the code filled in.

export const inviteLink=(code,origin=window.location.origin)=>`${origin}/join/${code}`

// The invite you opened, remembered while you sign up or log in. Only this tab, gone when the tab closes.
const KEY='invite'
export const saveInvite=(code)=>{ try{ sessionStorage.setItem(KEY,cleanCode(code)) } catch{ /* storage blocked: they can still type the code */ } }
export const readInvite=()=>{ try{ return cleanCode(sessionStorage.getItem(KEY)) } catch{ return '' } }
export const forgetInvite=()=>{ try{ sessionStorage.removeItem(KEY) } catch{ /* nothing to forget */ } }

// copies the link, returns what to tell the host. when copying isn't allowed, the code is easier to read out than a link.
export const copyInvite=async(code)=>{
    try{
        await navigator.clipboard.writeText(inviteLink(code))
        return 'Invite link copied. Send it to your friends'
    }
    catch{
        return `Couldn't copy. Send them the code ${code}`
    }
}
