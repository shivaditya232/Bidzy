const mongoose=require('mongoose');

//security headers for an API that only ever sends JSON (what helmet would set, minus the parts for web pages)
const securityHeaders=(req,res,next)=>{
    res.set({
        'X-Content-Type-Options':'nosniff',            //don't guess a content type: JSON stays JSON
        'X-Frame-Options':'DENY',                      //nothing here should ever be shown in an iframe
        'Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'", //a JSON reply can't load or run anything
        'Referrer-Policy':'no-referrer',
        'Cross-Origin-Opener-Policy':'same-origin'
    });
    //HTTPS only from now on (only once deployed; localhost is plain http)
    if(process.env.NODE_ENV==='production'){
        res.set('Strict-Transport-Security','max-age=15552000; includeSubDomains');
    }
    next();
};

//controllers reply {message:'Server error', error:error.message} on a crash. the error text is handy while
//developing but tells strangers about our internals, so in production it's dropped before the reply goes out.
const hideServerErrors=(req,res,next)=>{
    if(process.env.NODE_ENV!=='production') return next();
    const json=res.json.bind(res);
    res.json=(body)=>{
        if(res.statusCode>=500&&body&&typeof body==='object'&&'error' in body){
            const {error,...rest}=body;
            return json(rest);
        }
        return json(body);
    };
    next();
};

//router.param('id',checkObjectId('Player')): a malformed id is a clean 400, not a crash inside a query
const checkObjectId=(label)=>(req,res,next,value)=>{
    if(!mongoose.isValidObjectId(value)){
        return res.status(400).json({message:`That ${label.toLowerCase()} id isn't valid`});
    }
    next();
};

//no route matched: JSON instead of Express's HTML "Cannot GET" page
const notFound=(req,res)=>{
    res.status(404).json({message:'Not found'});
};

//the last stop for anything thrown and not caught (Express 5 also sends rejected async handlers here)
//eslint-disable-next-line no-unused-vars
const errorHandler=(err,req,res,next)=>{
    if(err.type==='entity.parse.failed'){
        return res.status(400).json({message:"That request body isn't valid JSON"});
    }
    if(err.type==='entity.too.large'){
        return res.status(413).json({message:'That request is too big'});
    }
    if(err.name==='CastError'){
        return res.status(400).json({message:'Invalid id'});
    }
    console.error('Unhandled error:',err);
    if(res.headersSent) return;
    res.status(err.status||500).json({message:'Server error'});
};

module.exports={securityHeaders,hideServerErrors,checkObjectId,notFound,errorHandler};
