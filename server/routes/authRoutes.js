const express=require('express');
const router=express.Router();
const {registerUser,loginUser,forgotPassword,resetPassword}=require('../controllers/authController');
const rateLimit=require('../middleware/rateLimit');

//login: 10 tries per 15 min for each IP + email pair, so guessing one account's password is slow,
//while a whole class on the same college wifi (one IP) can still log in to their own accounts
const loginLimit=rateLimit({
    windowMs:15*60*1000,
    max:10,
    key:(req)=>`${req.ip}|${typeof req.body?.email==='string' ? req.body.email.trim().toLowerCase() : ''}`,
    message:'Too many login attempts. Try again in a few minutes'
});
//sign-up: 30 new accounts per hour from one IP (again, roomy enough for a classroom)
const registerLimit=rateLimit({windowMs:60*60*1000,max:30,message:'Too many new accounts from this network. Try again later'});

//forgot password: 3 emails per 15 min to one address (nobody's inbox gets flooded), 30 an hour from one IP
const forgotLimit=rateLimit({
    windowMs:15*60*1000,
    max:3,
    key:(req)=>typeof req.body?.email==='string' ? req.body.email.trim().toLowerCase() : '',
    message:'Too many reset emails. Check your spam folder, or try again in a few minutes'
});
const forgotIpLimit=rateLimit({windowMs:60*60*1000,max:30,message:'Too many reset requests from this network. Try again later'});
const resetLimit=rateLimit({windowMs:15*60*1000,max:30,message:'Too many tries. Try again in a few minutes'});

router.post('/register',registerLimit,registerUser);
router.post('/login',loginLimit,loginUser);
router.post('/forgot',forgotIpLimit,forgotLimit,forgotPassword);
router.post('/reset',resetLimit,resetPassword);

module.exports=router;
