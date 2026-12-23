const mongoose=require('mongoose');

//price bands for the bid step. upTo:null = "and above" (must be the last band).
//same numbers the single auction used: <100 +5, <200 +10, <500 +20, else +25
const DEFAULT_INCREMENTS=[
    {upTo:100,step:5},
    {upTo:200,step:10},
    {upTo:500,step:20},
    {upTo:null,step:25}
];

//IPL-style squad rules. money is in the same unit as the purse (12000 = ₹120 crore in lakhs, 20 = ₹20 lakh).
//minPlayerPrice = the cheapest a remaining player can cost; used to keep enough purse for the minimum squad.
//a player is overseas when their country isn't homeCountry.
const DEFAULT_RULES={
    squadMin:19,
    squadMax:25,
    overseasMin:5,
    overseasMax:8,
    minPlayerPrice:20,
    homeCountry:'India'
};

const roomSchema=new mongoose.Schema({
    name:{
        type:String,
        required:true,
        trim:true,
        maxlength:60
    },
    inviteCode:{
        type:String,
        required:true,
        unique:true
    },
    host:{
        type:mongoose.Schema.Types.ObjectId,
        ref:'User',
        required:true
    },
    //ipl = teams pick one of the 10 franchises (real colours, max 10 teams). custom = teams name themselves and pick a colour.
    type:{
        type:String,
        enum:['ipl','custom'],
        default:'ipl'
    },
    //lobby = teams can join and settings can change. live/ended = locked.
    status:{
        type:String,
        enum:['lobby','live','ended'],
        default:'lobby'
    },
    //kept on the room so "is there a free slot?" + "take it" can be one atomic update
    teamCount:{
        type:Number,
        default:0
    },
    //while the IPL pack is being loaded: a lock, so a double click can't load it twice.
    //it runs out by itself, so a crash in the middle can't block the room forever.
    packLoadingUntil:{
        type:Date,
        default:null
    },
    settings:{
        purse:{type:Number,default:12000},
        timerSeconds:{type:Number,default:15},
        maxTeams:{type:Number,default:10},
        increments:{
            type:[{
                _id:false,
                upTo:{type:Number,default:null},
                step:{type:Number,required:true}
            }],
            default:()=>DEFAULT_INCREMENTS.map(band=>({...band}))
        },
        rules:{
            squadMin:{type:Number,default:DEFAULT_RULES.squadMin},
            squadMax:{type:Number,default:DEFAULT_RULES.squadMax},
            overseasMin:{type:Number,default:DEFAULT_RULES.overseasMin},
            overseasMax:{type:Number,default:DEFAULT_RULES.overseasMax},
            minPlayerPrice:{type:Number,default:DEFAULT_RULES.minPlayerPrice},
            homeCountry:{type:String,default:DEFAULT_RULES.homeCountry,trim:true}
        }
    }
},{timestamps:true});

//filter: no player pack is being loaded right now (or its lock ran out)
const notLoadingPack=()=>({$or:[{packLoadingUntil:null},{packLoadingUntil:{$lte:new Date()}}]});

module.exports=mongoose.model('Room',roomSchema);
module.exports.notLoadingPack=notLoadingPack;
module.exports.DEFAULT_INCREMENTS=DEFAULT_INCREMENTS;
module.exports.DEFAULT_RULES=DEFAULT_RULES;
