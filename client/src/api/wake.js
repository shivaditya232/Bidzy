import { API_URL } from './config'
import { createWakeTracker } from '../utils/wake'

// one tracker for the whole app: axios reports every request to it, <WakeNotice /> listens to it
export const wake=createWakeTracker()

// knock on the server's door as soon as the app opens, so it's waking up while you type your password
export const wakeServer=()=>{
    const done=wake.track()
    fetch(`${API_URL}/health`).catch(()=>{}).finally(done)
}
