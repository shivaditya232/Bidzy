const express=require('express');
const mongoose=require('mongoose');
const cors=require('cors');
const authRoutes=require('./routes/authRoutes');
const userRoutes=require('./routes/userRoutes');
//players, sets and the auction now live inside rooms: /api/rooms/:roomId/players etc.
const roomRoutes=require('./routes/roomRoutes');
const {checkOrigin}=require('./config/origins');
const rateLimit=require('./middleware/rateLimit');
const {securityHeaders,hideServerErrors,notFound,errorHandler}=require('./middleware/security');

//the Express app on its own (no database, no listen), so tests can start it on a spare port.
//server.js connects to MongoDB, adds socket.io and listens.
const createApp=()=>{
    const app=express();
    app.disable('x-powered-by');
    //on Render the app sits behind a proxy: trust it, so req.ip is the visitor's IP (for rate limits), not the proxy's
    if(process.env.TRUST_PROXY){
        app.set('trust proxy',Number(process.env.TRUST_PROXY)||1);
    }

    app.use(securityHeaders);
    app.use(hideServerErrors);
    app.use(cors({origin:checkOrigin}));
    //2mb: room for a bulk upload with small photos (each photo is at most 60 KB)
    app.use(express.json({limit:'2mb'}));
    //a ceiling for everything, per IP. a whole class on one college wifi shares an IP, and every board
    //re-reads 4-5 things after each player: 20 teams with a 5 s timer is already ~800 a minute
    app.use('/api',rateLimit({windowMs:60*1000,max:3000}));

    app.use('/api/auth',authRoutes);
    app.use('/api/users',userRoutes);
    app.use('/api/rooms',roomRoutes);
    app.get('/',(req,res)=>{
        res.send("Bidzy API is running");
    });
    //for Render's health check (and the client's wake-up ping): 200 once the database is connected.
    //outside /api, so the rate limit never blocks it
    app.get('/health',(req,res)=>{
        const db=mongoose.connection.readyState===1 ? 'connected' : 'not connected';
        res.status(db==='connected' ? 200 : 503).json({ok:db==='connected',db});
    });

    app.use(notFound);
    app.use(errorHandler);
    return app;
};

module.exports=createApp;
