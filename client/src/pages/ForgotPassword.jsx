import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import AuthLayout from '../components/AuthLayout'
import Field from '../components/ui/Field'
import Button from '../components/ui/Button'
import { forgotPassword } from '../api/auth'
import { errorMessage } from '../api/axios'
import { validateEmail, hasErrors } from '../utils/validate'

const backLink='font-semibold text-fg underline underline-offset-[3px]'

// Type your email, get a link to choose a new password.
// It never says whether the account exists: that would tell anyone who's on Bidzy.
function ForgotPassword(){
    const { state }=useLocation()
    const [email,setEmail]=useState(state?.email||'') // whatever you'd typed on the login page
    const [submitted,setSubmitted]=useState(false)
    const [serverError,setServerError]=useState('')
    const [busy,setBusy]=useState(false)
    const [sentTo,setSentTo]=useState('')

    const errors=validateEmail({email})

    const handleSubmit=async(e)=>{
        e.preventDefault()
        setSubmitted(true)
        if(busy) return
        if(hasErrors(errors)){
            document.getElementById('forgot-email')?.focus()
            return
        }
        setBusy(true)
        try{
            await forgotPassword(email.trim())
            setSentTo(email.trim())
        }
        catch(err){
            setServerError(err.response ? errorMessage(err) : "Can't reach Bidzy right now. Check your connection and try again.")
        }
        setBusy(false)
    }

    if(sentTo){
        return (
            <AuthLayout title="Check your email" subtitle="The link works once, for 30 minutes.">
                <div role="status" className="grid gap-2 text-[15px] leading-relaxed text-fg-2">
                    <p className="m-0">If <b className="font-semibold break-words text-fg">{sentTo}</b> has a Bidzy account, a link to choose a new password is on its way.</p>
                    <p className="m-0">Nothing after a minute? Look in spam.</p>
                </div>
                <Button kind="secondary" onClick={()=>{ setSentTo(''); setSubmitted(false) }}>Use another email</Button>
                <p className="m-0 text-center text-sm text-fg-2"><Link to="/login" className={backLink}>Back to log in</Link></p>
            </AuthLayout>
        )
    }

    return (
        <AuthLayout title="Forgot password?" subtitle="We'll email you a link to choose a new one.">
            <form className="grid gap-4" onSubmit={handleSubmit} noValidate>
                <Field id="forgot-email" label="Email" type="email" inputMode="email" value={email} onChange={e=>{ setEmail(e.target.value); setServerError('') }}
                    error={submitted ? errors.email : undefined} autoComplete="email" placeholder="you@college.edu" />

                {serverError && <p role="alert" className="m-0 rounded-xl bg-alert/10 px-3.5 py-2.5 text-sm text-alert">{serverError}</p>}

                <Button kind="primary" type="submit" className="mt-1 w-full" aria-busy={busy}>
                    {busy ? 'Sending…' : 'Send the link'}
                </Button>
                <p className="m-0 text-center text-sm text-fg-2">
                    Remembered it? <Link to="/login" className={backLink}>Log in</Link>
                </p>
            </form>
        </AuthLayout>
    )
}

export default ForgotPassword
