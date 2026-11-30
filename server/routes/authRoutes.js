const express=require('express');
const router=express.Router();
const {registerUser,loginUser}=require('../controllers/authController');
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

router.post('/register',registerLimit,registerUser);
router.post('/login',loginLimit,loginUser);

module.exports=router;
