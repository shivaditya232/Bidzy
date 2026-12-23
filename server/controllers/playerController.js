const Player=require('../models/Player');
const Set=require('../models/Set');
const {checkImage,cleanCredit}=require('../utils/playerImage');
const {checkPlayer}=require('../utils/playerInput');

//the only fields a host may send for a player. status, soldTo, soldPrice, order and room are the
//auction's business: copying the whole body would let a request mark a player "sold" to anyone.
const PLAYER_FIELDS=['name','role','country','basePrice','stats','set','image'];
const pickPlayer=(body={})=>Object.fromEntries(PLAYER_FIELDS.filter(f=>body[f]!==undefined).map(f=>[f,body[f]]));
const MAX_BULK=500;

//order is per room: each room's players are numbered 1,2,3...
const getNextOrderStart=async (roomId)=>{
    const lastPlayer=await Player.findOne({room:roomId}).sort({order:-1});
    if(lastPlayer){
        return lastPlayer.order+1;
    }
    else{
        return 1;
    }
}

const getPlayers=async (req,res)=>{
    try{
        const players=await Player.find({room:req.room._id}).populate('set').populate('soldTo','teamName');
        const sorted=players.sort((a,b)=>{
            if(a.set.sequence!==b.set.sequence){
                return a.set.sequence-b.set.sequence;
            }
            return a.order-b.order;
        });
        res.status(200).json(sorted);
    }
    catch(error){
        console.error('getPlayers failed:',error.message);
        res.status(500).send({message:'Servor error',error:error.message});
    }
};

const createPlayer=async (req,res)=>{
    try{
        const problem=checkPlayer(req.body);
        if(problem){
            return res.status(400).json({message:problem});
        }
        const {set}=req.body;
        const imageProblem=checkImage(req.body.image);
        if(imageProblem){
            return res.status(400).json({message:imageProblem});
        }
        //the set has to be one of THIS room's sets
        const setExists=await Set.findOne({_id:set,room:req.room._id});
        if(!setExists){
            return res.status(400).json({message:'No existing set'});
        }
        const startOrder=await getNextOrderStart(req.room._id);
        const player=await Player.create({...pickPlayer(req.body),imageCredit:cleanCredit(req.body.imageCredit),order:startOrder,room:req.room._id});
        res.status(201).json({message:'Player created succesfully',player});
    }
    catch(error){
        console.error('createPlayer failed:',error.message);
        res.status(500).send({message:'Servor error',error:error.message});
    }
}

const updatePlayer=async (req,res)=>{
    try{
        const {imageCredit}=req.body;
        const updates=pickPlayer(req.body);
        const problem=checkPlayer(updates,{partial:true});
        if(problem){
            return res.status(400).json({message:problem});
        }
        //the host saved this player's role: it's no longer a guess
        if(updates.role!==undefined) updates.roleGuessed=false;
        const imageProblem=checkImage(updates.image);
        if(imageProblem){
            return res.status(400).json({message:imageProblem});
        }
        //a new photo (or none) comes with its own credit, or no credit at all
        const unset={};
        if(imageCredit!==undefined){
            const credit=cleanCredit(imageCredit);
            if(credit) updates.imageCredit=credit;
            else unset.imageCredit=1;
        }
        if(updates.set!==undefined){
            const setExists=await Set.findOne({_id:updates.set,room:req.room._id});
            if(!setExists){
                return res.status(400).json({message:'No existing set'});
            }
        }
        const player=await Player.findOneAndUpdate({_id:req.params.id,room:req.room._id},{$set:updates,$unset:unset},{
            new:true,
            runValidators:true
        });

        if(!player){
            return res.status(404).json({message:"Player not found"});
        }

        res.status(200).json({message:"Player updated successfully",player});

    }
    catch(error){
        console.error('updatePlayer failed:',error.message);
        res.status(500).json({message:"Server error",error:error.message});
    }
};

const bulkCreatePlayers=async (req,res)=>{
    try{
        const players=req.body.players;
        if(!Array.isArray(players)||players.length===0||players.length>MAX_BULK){
            return res.status(400).json({message:`Send between 1 and ${MAX_BULK} players`});
        }

        for (const player of players) {
      const problem=checkPlayer(player);
      if(problem){
        return res.status(400).json({message:problem});
      }
      const setExists = await Set.findOne({_id:player.set,room:req.room._id});
      if (!setExists) {
        return res.status(400).json({ message: `Invalid set ID for player ${player.name}` });
      }
      const imageProblem=checkImage(player.image);
      if(imageProblem){
        return res.status(400).json({message:`${player.name}: ${imageProblem}`});
      }
    }

        const startOrder=await getNextOrderStart(req.room._id);

        const withOrder=players.map((player,index)=>{
            return {...pickPlayer(player),imageCredit:cleanCredit(player.imageCredit),order:startOrder+index,room:req.room._id};
        })

        const created=await Player.insertMany(withOrder);
        res.status(201).json({message:created.length+"players uploaded",players:created});
    }
    catch(error){
        console.error('bulkCreatePlayers failed:',error.message);
        res.status(500).json({message:"Server error",error:error.message});
    }

};
const deletePlayer=async (req,res)=>{
    try{
        const player=await Player.findOne({_id:req.params.id,room:req.room._id});
        if(!player){
            return res.status(404).json({message:'Player not found'});
        }
        if(player.status!=='pending'){
            return res.status(400).json({message:'Only pending players can be deleted'});
        }
        //status again in the filter: he may have come up for bidding since we read him
        const {deletedCount}=await Player.deleteOne({_id:player._id,status:'pending'});
        if(deletedCount===0){
            return res.status(400).json({message:'Only pending players can be deleted'});
        }
        res.status(200).json({message:'Player deleted successfully'});
    }
    catch(error){
        console.error('deletePlayer failed:',error.message);
        res.status(500).json({message:'Server error',error:error.message});
    }
};

module.exports={bulkCreatePlayers,getPlayers,createPlayer,updatePlayer,deletePlayer};
