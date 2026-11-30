require('dotenv').config();
const http=require('http');
const connectDB=require('./config/db');
const socketConfig=require('./config/socket');
const createApp=require('./app');

//fail fast: without these the server would start and then break on the first request
for(const name of ['MONGO_URI','JWT_SECRET']){
    if(!process.env[name]){
        console.error(`Missing ${name} in the environment (server/.env). See server/.env.example`);
        process.exit(1);
    }
}

const app=createApp();
const server=http.createServer(app);
const io=socketConfig.init(server);
connectDB();

const PORT=process.env.PORT||5000;
server.listen(PORT,()=>{
    console.log("Server running on port "+PORT);
});

io.on('connection',(socket)=>{
    console.log('A client connected:',socket.id);

    socket.on('disconnect',()=>{
        console.log('A client disconnected',socket.id);
    });
});
