const bcrypt=require('bcryptjs');
const crypto=require('crypto');
const User=require('../models/User');
const {signLogin}=require('../utils/loginToken');
const {sendEmail,resetEmail}=require('../utils/mailer');
const {allowedOrigins}=require('../config/origins');
const {dropUser}=require('../config/socket');

const RESET_MINUTES=30;
const hashToken=(token)=>crypto.createHash('sha256').update(token).digest('hex');

const registerUser=async (req,res)=>{
    try{
        //only these three are read. role/teamName/purse in the body are ignored on purpose.
        const name=typeof req.body.name==='string' ? req.body.name.trim() : '';
        const email=typeof req.body.email==='string' ? req.body.email.trim().toLowerCase() : '';
        const password=typeof req.body.password==='string' ? req.body.password : '';

        if(!name||!email||!password){
            return res.status(400).json({message:"Name, email and password are required"});
        }
        if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){
            return res.status(400).json({message:"Enter a valid email"});
        }
        if(password.length<6){
            return res.status(400).json({message:"Password must be at least 6 characters"});
        }

        const existingUser= await User.findOne({email});
        if(existingUser){
            return res.status(400).json({message:"User already exists with this email"});
        }

        const hashedPassword=await bcrypt.hash(password,10);

        const newUser=await User.create({
            name,
            email,
            password:hashedPassword
        });

        //log them straight in after sign-up
        const token=signLogin(newUser);

        res.status(201).json({
            message:"User created successfully",
            token,
            user:{
                id:newUser._id,
                name:newUser.name,
                email:newUser.email
            }
        });
    }
    catch(error){
        //two sign-ups with the same email at the same instant: both pass findOne, the unique index rejects the second
        if(error.code===11000){
            return res.status(400).json({message:"User already exists with this email"});
        }
        console.error('registerUser failed:',error.message);
        res.status(500).json({message:"server error",error:error.message});
    }
};

const loginUser=async(req,res)=>{
    try{
        const email=typeof req.body.email==='string' ? req.body.email.trim().toLowerCase() : '';
        const password=typeof req.body.password==='string' ? req.body.password : '';
        if(!email||!password){
            return res.status(400).json({message:"Email and password are required"});
        }

        const user=await User.findOne({email}).select('+tokenVersion');
        if(!user){
            return res.status(400).json({message:"Invalid email or password"});
        }
        const isMatch=await bcrypt.compare(password,user.password);
        if(!isMatch){
            return res.status(400).json({message:'Invalid email or password'});
        }
        //token only says who you are. what you're allowed to do is looked up fresh on each request.
        const token=signLogin(user);
        res.status(200).json({
            token,
            user:{
                id:user._id,
                name:user.name,
                email:user.email
            }
        });
    }
    catch(error){
        console.error('loginUser failed:',error.message);
        res.status(500).json({message:"Servor error",error:error.message});
    }
};

//POST /auth/forgot {email}: emails a link to choose a new password.
//the reply is the same whether or not the account exists, so nobody can use this to find out who's on Bidzy
const forgotPassword=async (req,res)=>{
    try{
        const email=typeof req.body.email==='string' ? req.body.email.trim().toLowerCase() : '';
        if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){
            return res.status(400).json({message:'Enter a valid email'});
        }
        const user=await User.findOne({email}).select('_id email');
        //answer before the slow part: waiting for the email would give away that the account exists
        res.status(200).json({message:'If that email has an account, a reset link is on its way'});
        if(!user) return;

        const token=crypto.randomBytes(32).toString('base64url');
        //a newer link replaces the older one
        await User.updateOne({_id:user._id},{$set:{
            resetTokenHash:hashToken(token),
            resetExpiresAt:new Date(Date.now()+RESET_MINUTES*60*1000)
        }});
        //our own site from the settings, never from the request (its headers can be faked).
        //the token sits after the #, which browsers don't send to any server, so it stays out of access logs
        const link=`${allowedOrigins()[0]}/reset#${token}`;
        await sendEmail({to:user.email,...resetEmail(link,RESET_MINUTES)});
    }
    catch(error){
        console.error('forgotPassword failed:',error.message);
        if(res.headersSent) return; //already answered; they can ask for another link
        res.status(500).json({message:'Server error',error:error.message});
    }
};

//POST /auth/reset {token,password}: sets the new password, logs out every device, and logs this one in
const resetPassword=async (req,res)=>{
    try{
        const token=typeof req.body.token==='string' ? req.body.token : '';
        const password=typeof req.body.password==='string' ? req.body.password : '';
        if(password.length<6){
            return res.status(400).json({message:'Password must be at least 6 characters'});
        }
        const hashedPassword=await bcrypt.hash(password,10);
        //one update finds the link and uses it up, so two taps at once can't both use it
        const user=await User.findOneAndUpdate(
            {resetTokenHash:hashToken(token),resetExpiresAt:{$gt:new Date()}},
            {
                $set:{password:hashedPassword},
                $inc:{tokenVersion:1},
                $unset:{resetTokenHash:1,resetExpiresAt:1}
            },
            {returnDocument:'after'}
        ).select('+tokenVersion');
        if(!user){
            return res.status(400).json({message:'This link has expired or was already used'});
        }
        dropUser(user._id);
        res.status(200).json({
            token:signLogin(user),
            user:{
                id:user._id,
                name:user.name,
                email:user.email
            }
        });
    }
    catch(error){
        console.error('resetPassword failed:',error.message);
        res.status(500).json({message:'Server error',error:error.message});
    }
};

module.exports={registerUser,loginUser,forgotPassword,resetPassword};
