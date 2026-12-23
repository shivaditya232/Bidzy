//sends email through Brevo's web API (a normal HTTPS request, so it works on hosts that block mail ports).
//needs BREVO_API_KEY and MAIL_FROM (an address you verified as a sender in Brevo).
//without them: while developing, the email is printed in this terminal instead. in production it's only an error in the
//log, never the text, because a reset link in the logs would let anyone who reads them into the account.
const BREVO_URL='https://api.brevo.com/v3/smtp/email';

const sendEmail=async ({to,subject,text,html})=>{
    const {BREVO_API_KEY,MAIL_FROM,NODE_ENV}=process.env;
    if(!BREVO_API_KEY||!MAIL_FROM){
        if(NODE_ENV==='production') throw new Error('Email is not set up: BREVO_API_KEY and MAIL_FROM are needed');
        console.log(`\n--- email to ${to} (not sent: no BREVO_API_KEY) ---\n${subject}\n\n${text}\n---\n`);
        return;
    }
    const res=await fetch(BREVO_URL,{
        method:'POST',
        headers:{'api-key':BREVO_API_KEY,'Content-Type':'application/json',Accept:'application/json'},
        body:JSON.stringify({sender:{name:'Bidzy',email:MAIL_FROM},to:[{email:to}],subject,textContent:text,htmlContent:html}),
        signal:AbortSignal.timeout(10000)
    });
    if(!res.ok){
        throw new Error(`Brevo said ${res.status}: ${(await res.text()).slice(0,200)}`);
    }
};

//the name on the account is left out on purpose: whoever signed up chose it, so it could hold anything
const resetEmail=(link,minutes)=>({
    subject:'Reset your Bidzy password',
    text:`Someone asked to reset the password for your Bidzy account.\n\nChoose a new one here (works once, for ${minutes} minutes):\n${link}\n\nWasn't you? Ignore this email. Your password stays the same.`,
    html:`<div style="background:#07080c;padding:32px 16px;font-family:Arial,sans-serif">
<div style="max-width:440px;margin:0 auto;background:#10131a;border-radius:20px;padding:32px;color:#f5f3ec">
<p style="margin:0 0 24px;font-size:20px;font-weight:900;letter-spacing:1px">BIDZY</p>
<h1 style="margin:0 0 12px;font-size:26px;line-height:1.15">Choose a new password</h1>
<p style="margin:0 0 24px;color:#b9bbc2;font-size:15px;line-height:1.5">Someone asked to reset the password for your Bidzy account. This link works once, for ${minutes} minutes.</p>
<a href="${link}" style="display:inline-block;background:#fff1cf;color:#07080c;text-decoration:none;font-weight:700;font-size:16px;padding:14px 24px;border-radius:12px">Reset password</a>
<p style="margin:24px 0 0;color:#8b8e98;font-size:13px;line-height:1.5">Wasn't you? Ignore this email. Your password stays the same.</p>
</div></div>`
});

module.exports={sendEmail,resetEmail};
