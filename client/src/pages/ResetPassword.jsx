import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import AuthLayout from '../components/AuthLayout'
import Field from '../components/ui/Field'
import Button from '../components/ui/Button'
import PasswordToggle from '../components/PasswordToggle'
import { resetPassword } from '../api/auth'
import { errorMessage } from '../api/axios'
import { HOME_PATH } from '../api/rooms'
import { validateNewPassword, hasErrors } from '../utils/validate'

// The page behind the emailed link: /reset#<token>. The part after the # never reaches a server on its own.
function ResetPassword(){
    const navigate=useNavigate()
    const token=useLocation().hash.slice(1)
    const [password,setPassword]=useState('')
    const [submitted,setSubmitted]=useState(false)
    const [serverError,setServerError]=useState('')
    const [deadToken,setDeadToken]=useState(null) // the link the server refused: a newer one opened in this tab starts fresh
    const [busy,setBusy]=useState(false)
    const [showPassword,setShowPassword]=useState(false)

    const errors=validateNewPassword({password})

    const handleSubmit=async(e)=>{
        e.preventDefault()
        setSubmitted(true)
        if(busy) return
        if(hasErrors(errors)){
            document.getElementById('reset-password')?.focus()
            return
        }
        setBusy(true)
        try{
            await resetPassword({token,password})
            navigate(HOME_PATH,{replace:true,state:{notice:'Password changed. Your other devices are logged out'}})
        }
        catch(err){
            if(/expired or was already used/i.test(err.response?.data?.message||'')) setDeadToken(token)
            else setServerError(err.response ? errorMessage(err) : "Can't reach Bidzy right now. Check your connection and try again.")
            setBusy(false)
        }
    }

    if(!token||deadToken===token){
        return (
            <AuthLayout title="This link is done" subtitle="It has expired, was already used, or a newer one was sent.">
                <Button kind="primary" as={Link} to="/forgot" className="w-full">Get a new link</Button>
            </AuthLayout>
        )
    }

    return (
        <AuthLayout title="New password" subtitle="Choose one and you're back in.">
            <form className="grid gap-4" onSubmit={handleSubmit} noValidate>
                <Field id="reset-password" label="New password" type={showPassword ? 'text' : 'password'} value={password} onChange={e=>{ setPassword(e.target.value); setServerError('') }}
                    error={submitted ? errors.password : undefined} hint="At least 6 characters" autoComplete="new-password"
                    after={<PasswordToggle shown={showPassword} onToggle={()=>setShowPassword(s=>!s)} />} />

                {serverError && <p role="alert" className="m-0 rounded-xl bg-alert/10 px-3.5 py-2.5 text-sm text-alert">{serverError}</p>}

                <Button kind="primary" type="submit" className="mt-1 w-full" aria-busy={busy}>
                    {busy ? 'Saving…' : 'Save and log in'}
                </Button>
            </form>
        </AuthLayout>
    )
}

export default ResetPassword
