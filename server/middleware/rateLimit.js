//a small rate limiter: at most `max` requests per `windowMs` for each key (IP, user, IP+email...).
//counts live in memory, so they reset when the server restarts and aren't shared between two server
//processes. fine for one Render instance; with several you'd keep the counts in Redis instead.
//
//  router.post('/login',rateLimit({windowMs:15*60*1000,max:10,key:(req)=>req.ip,message:'Too many tries'}),loginUser)
const rateLimit=({windowMs,max,key=(req)=>req.ip,message='Too many requests, slow down a little'})=>{
    const hits=new Map(); //key -> {count, resetAt}

    return (req,res,next)=>{
        const now=Date.now();
        const k=key(req);
        let entry=hits.get(k);
        if(!entry||entry.resetAt<=now){
            entry={count:0,resetAt:now+windowMs};
            hits.set(k,entry);
        }
        entry.count++;

        //forget finished windows now and then so the map can't grow forever
        if(hits.size>5000){
            for(const [oldKey,old] of hits){
                if(old.resetAt<=now) hits.delete(oldKey);
            }
        }

        const secondsLeft=Math.ceil((entry.resetAt-now)/1000);
        res.set('RateLimit-Limit',String(max));
        res.set('RateLimit-Remaining',String(Math.max(0,max-entry.count)));
        res.set('RateLimit-Reset',String(secondsLeft));
        if(entry.count>max){
            res.set('Retry-After',String(secondsLeft));
            return res.status(429).json({message});
        }
        next();
    };
};

module.exports=rateLimit;
