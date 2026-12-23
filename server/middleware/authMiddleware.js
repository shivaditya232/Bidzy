const {readLogin}=require('../utils/loginToken');

const protect=async (req,res,next)=>{
    const authHeader=req.headers.authorization;
    if(!authHeader||!authHeader.startsWith('Bearer ')){
        return res.status(401).json({message:"No token provided,access denied"});
    }
    const token=authHeader.split(' ')[1];

    try{
        //a real token, for an account that still exists, and not from before a password reset.
        //what you may do inside a room is checked later by loadRoomMember / requireHost / requireTeam.
        const {user,problem}=await readLogin(token);
        if(problem){
            return res.status(401).json({message:problem});
        }
        req.user={id:user._id.toString()};
        next();
    }
    catch(error){
        console.error('protect failed:',error.message);
        res.status(500).json({message:'Server error',error:error.message});
    }
};

module.exports={protect};