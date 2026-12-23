import { Navigate, useParams } from 'react-router-dom'
import { isLoggedIn } from '../api/auth'
import { HOME_PATH } from '../api/rooms'
import { saveInvite } from '../utils/invite'

// An invite link was opened (/join/HB4C9X). Remember the code, then go to the lobby, which opens the join popup.
// Not logged in yet: sign up (or log in) first, the code waits.
function JoinLink(){
    const { code }=useParams()
    saveInvite(code)
    return <Navigate to={isLoggedIn() ? HOME_PATH : '/signup'} replace />
}

export default JoinLink
