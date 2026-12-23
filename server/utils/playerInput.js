const mongoose=require('mongoose');

const ROLES=['Batsman','Bowler','Allrounder','Wicketkeeper'];
const MAX_TEXT=60;
const MAX_PRICE=1000000000;

//checks the player fields a host sent. pure function: returns an error message, or null when they're fine.
//  partial = an edit: only the fields that were sent are checked
const checkPlayer=(player,{partial=false}={})=>{
    if(!player||typeof player!=='object') return 'Player details are missing';
    const sent=(field)=>!partial||player[field]!==undefined;

    if(sent('name')){
        if(typeof player.name!=='string'||!player.name.trim()) return "Enter the player's name";
        if(player.name.trim().length>MAX_TEXT) return `Player names can be up to ${MAX_TEXT} characters`;
    }
    if(sent('role')&&!ROLES.includes(player.role)) return 'Pick a role from the list';
    if(sent('basePrice')&&(!Number.isInteger(player.basePrice)||player.basePrice<1||player.basePrice>MAX_PRICE)){
        return 'Base price must be a whole number above 0';
    }
    if(player.country!==undefined&&player.country!==null&&(typeof player.country!=='string'||player.country.length>MAX_TEXT)){
        return `Country can be up to ${MAX_TEXT} characters`;
    }
    if(sent('set')&&!mongoose.isValidObjectId(player.set)) return 'No existing set';
    if(player.stats!==undefined){
        if(typeof player.stats!=='object'||player.stats===null||Array.isArray(player.stats)) return "Stats aren't valid";
        for(const value of Object.values(player.stats)){
            if(typeof value!=='number'||!Number.isFinite(value)||value<0) return 'Stats must be numbers, 0 or more';
        }
    }
    return null;
};

module.exports={checkPlayer};
