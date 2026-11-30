//which websites may call this API (and open sockets to it). set CLIENT_ORIGIN in .env, comma separated:
//  CLIENT_ORIGIN=https://bidzy.vercel.app,http://localhost:5173
//nothing set -> only the local Vite dev server.
const DEFAULT_ORIGINS=['http://localhost:5173'];

const allowedOrigins=()=>{
    const list=(process.env.CLIENT_ORIGIN||'').split(',').map(o=>o.trim().replace(/\/$/,'')).filter(Boolean);
    return list.length ? list : DEFAULT_ORIGINS;
};

//for the cors package and socket.io. no Origin header = not a browser (curl, tests, server to server): allowed,
//because CORS only protects browsers anyway. a browser from any other site gets no CORS headers and is blocked.
const checkOrigin=(origin,callback)=>{
    if(!origin||allowedOrigins().includes(origin)){
        return callback(null,true);
    }
    callback(null,false);
};

module.exports={allowedOrigins,checkOrigin};
