const mongoose=require('mongoose');
const Membership=require('../models/Membership');

const {checkOrigin}=require('./origins');
const {readLogin}=require('../utils/loginToken');

let io;

//runs once per connection, before 'connection' fires. no valid token -> the socket is refused.
const authenticateSocket=async (socket,next)=>{
    try{
        const token=socket.handshake.auth && socket.handshake.auth.token;
        if(!token){
            return next(new Error('No token provided'));
        }
        const {user,problem}=await readLogin(token);
        if(problem){
            return next(new Error(problem));
        }
        socket.data.userId=user._id.toString();
        next();
    }
    catch(error){
        console.error('socket auth failed:',error.message);
        next(new Error('Server error'));
    }
};

//client asks to follow a room's live events. only members get in.
//a socket follows one room at a time, so joining a new one leaves the old one.
const handleJoinRoom=(socket)=>async (roomId,ack)=>{
    const reply=typeof ack==='function' ? ack : ()=>{};
    try{
        if(typeof roomId!=='string'||!mongoose.isValidObjectId(roomId)){
            return reply({ok:false,message:'Room not found'});
        }
        const member=await Membership.findOne({room:roomId,user:socket.data.userId});
        if(!member){
            return reply({ok:false,message:"You're not a member of this room"});
        }
        for(const joined of socket.rooms){
            if(joined!==socket.id&&joined!==roomId){
                socket.leave(joined);
            }
        }
        socket.join(roomId);
        reply({ok:true,role:member.role});
    }
    catch(error){
        console.error('join-room failed:',error.message);
        reply({ok:false,message:'Server error'});
    }
};

module.exports={
    init:(server)=>{
        const {Server}=require('socket.io');
        //same allowed websites as the REST API (config/origins.js)
        io=new Server(server,{
            cors:{origin:checkOrigin}
        });
        io.use(authenticateSocket);
        io.on('connection',(socket)=>{
            socket.on('join-room',handleJoinRoom(socket));
        });
        return io;
    },
    getIO:()=>{
        if(!io){
            throw new Error("Socket.io not initialized yet");
        }
        return io;
    },
    //send an event only to the sockets that joined this room
    emitToRoom:(roomId,event,data)=>{
        if(!io){
            throw new Error("Socket.io not initialized yet");
        }
        io.to(roomId.toString()).emit(event,data);
    },
    //stop sending a room's events to someone who left it (userId), or to everyone when the room is gone
    dropFromRoom:async (roomId,userId)=>{
        if(!io) return;
        try{
            const sockets=await io.in(roomId.toString()).fetchSockets();
            for(const socket of sockets){
                if(!userId||socket.data.userId===userId.toString()) socket.leave(roomId.toString());
            }
        }
        catch(error){
            console.error('dropFromRoom failed:',error.message);
        }
    },
    //hang up on every open page of this account (after a password reset). they can only come back with a new login
    dropUser:(userId)=>{
        if(!io) return;
        for(const socket of io.sockets.sockets.values()){
            if(socket.data.userId===userId.toString()) socket.disconnect(true);
        }
    }


};
