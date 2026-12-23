const mongoose=require('mongoose');

const UserSchema=new mongoose.Schema({
    name:{
        type:String,
        required:true
    },
    email:{
        type:String,
        required:true,
        unique:true,
        lowercase:true,
        trim:true
    },
    password:{
        type:String,
        required:true
    },
    //goes up by one on a password reset: logins made before it stop working (utils/loginToken.js)
    tokenVersion:{
        type:Number,
        default:0,
        select:false
    },
    //the open "forgot password" link, if any. only a hash is kept, so a leaked database can't be used to reset anyone
    resetTokenHash:{
        type:String,
        select:false
    },
    resetExpiresAt:{
        type:Date,
        select:false
    }
    //role, team name and purse are per room now: see Membership
},{
    timestamps:true
});

module.exports=mongoose.model('User',UserSchema);