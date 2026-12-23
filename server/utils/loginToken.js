const jwt=require('jsonwebtoken');
const User=require('../models/User');

//a login token says who you are (id) and which "version" of your logins it belongs to (v).
//a password reset raises the account's tokenVersion, so every token made before it stops working.
const signLogin=(user)=>jwt.sign({id:user._id,v:user.tokenVersion||0},process.env.JWT_SECRET,{expiresIn:'7d'});

//token -> {user} or {problem}. used by the REST API and the sockets. a database error is thrown, not a problem.
const readLogin=async (token)=>{
    let decoded;
    try{
        decoded=jwt.verify(token,process.env.JWT_SECRET);
    }
    catch(error){
        return {problem:'Invalid or expired token'};
    }
    //make sure the account still exists, so a deleted user is locked out straight away
    const user=await User.findById(decoded.id).select('_id +tokenVersion');
    if(!user) return {problem:'Account no longer exists'};
    //tokens from before versions existed have no v: they count as 0
    if((decoded.v||0)!==(user.tokenVersion||0)) return {problem:'Your password was changed. Log in again'};
    return {user};
};

module.exports={signLogin,readLogin};
