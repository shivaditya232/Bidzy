// C1 tests: the app over real HTTP (security headers, CORS, error replies, rate limits, input checks).
// Uses its own database (bidzy_test_security). Run with: npm test
const path=require('path');
require('dotenv').config({path:path.join(__dirname,'..','.env'),quiet:true});
const {test,before,after}=require('node:test');
const assert=require('node:assert');
const http=require('http');
const mongoose=require('mongoose');
require('../config/socket').init(http.createServer());
const createApp=require('../app');
//the app loads the auction controller, whose 1 s timer loop would keep this test process alive
const {autoAdvanceTimer}=require('../controllers/auctionController');
const rateLimit=require('../middleware/rateLimit');
const {checkObjectId,hideServerErrors}=require('../middleware/security');
const User=require('../models/User');
const Room=require('../models/Room');
const Membership=require('../models/Membership');
const Set=require('../models/Set');
const Player=require('../models/Player');

const TEST_DB='bidzy_test_security';
let server,base;

const call=async(method,url,{body,token,headers={},raw}={})=>{
    const res=await fetch(base+url,{
        method,
        headers:{...(body!==undefined||raw ? {'Content-Type':'application/json'} : {}),...(token ? {Authorization:`Bearer ${token}`} : {}),...headers},
        body:raw??(body===undefined ? undefined : JSON.stringify(body))
    });
    let json=null;
    try{ json=await res.json(); } catch{ /* not JSON */ }
    return {status:res.status,headers:res.headers,body:json};
};

before(async()=>{
    clearInterval(autoAdvanceTimer);
    process.env.CLIENT_ORIGIN='https://bidzy.example';
    await mongoose.connect(process.env.MONGO_URI,{dbName:TEST_DB});
    assert.strictEqual(mongoose.connection.name,TEST_DB,'refusing to run outside the test database');
    await Promise.all([User.deleteMany({}),Room.deleteMany({}),Membership.deleteMany({}),Set.deleteMany({}),Player.deleteMany({})]);
    await Promise.all([User.syncIndexes(),Room.syncIndexes(),Membership.syncIndexes(),Set.syncIndexes()]);
    server=http.createServer(createApp());
    await new Promise(r=>server.listen(0,r));
    base=`http://127.0.0.1:${server.address().port}`;
});

after(async()=>{
    //fetch keeps connections open for reuse; close them or server.close() waits forever
    server.closeAllConnections();
    await new Promise(r=>server.close(r));
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
});

test('security headers on every reply, and no x-powered-by',async()=>{
    const res=await call('GET','/');
    assert.strictEqual(res.headers.get('x-content-type-options'),'nosniff');
    assert.strictEqual(res.headers.get('x-frame-options'),'DENY');
    assert.match(res.headers.get('content-security-policy'),/default-src 'none'/);
    assert.strictEqual(res.headers.get('x-powered-by'),null);
});

test('health check: 200 with the database state, outside the rate-limited /api',async()=>{
    const res=await call('GET','/health');
    assert.strictEqual(res.status,200);
    assert.deepStrictEqual(res.body,{ok:true,db:'connected'});
});

test('CORS: the allowed site gets the header, any other site does not',async()=>{
    const ok=await call('GET','/',{headers:{Origin:'https://bidzy.example'}});
    assert.strictEqual(ok.headers.get('access-control-allow-origin'),'https://bidzy.example');
    const other=await call('GET','/',{headers:{Origin:'https://evil.example'}});
    assert.strictEqual(other.headers.get('access-control-allow-origin'),null);
});

test('errors come back as JSON: unknown route 404, broken JSON 400',async()=>{
    const missing=await call('GET','/api/nothing-here');
    assert.strictEqual(missing.status,404);
    assert.deepStrictEqual(missing.body,{message:'Not found'});
    const broken=await call('POST','/api/auth/login',{raw:'{"email": '});
    assert.strictEqual(broken.status,400);
    assert.match(broken.body.message,/isn't valid JSON/);
});

test('rate limit: the 4th request in the window gets 429 with Retry-After',async()=>{
    const limit=rateLimit({windowMs:60000,max:3,key:()=>'same'});
    const results=[];
    for(let i=0;i<4;i++){
        results.push(await new Promise(resolve=>{
            const res={code:200,headers:{},set(k,v){ this.headers[k]=v; return this; },status(c){ this.code=c; return this; },json(){ resolve({code:this.code,headers:this.headers}); }};
            limit({ip:'1.2.3.4'},res,()=>resolve({code:200,headers:res.headers}));
        }));
    }
    assert.deepStrictEqual(results.map(r=>r.code),[200,200,200,429]);
    assert.ok(Number(results[3].headers['Retry-After'])>0);
});

test('login is limited per IP + email: 10 wrong tries, then 429',async()=>{
    const codes=[];
    for(let i=0;i<11;i++){
        codes.push((await call('POST','/api/auth/login',{body:{email:'victim@test.com',password:'wrong'+i}})).status);
    }
    assert.deepStrictEqual(codes.slice(0,10),Array(10).fill(400));
    assert.strictEqual(codes[10],429);
    //a different account from the same network is not locked out
    const other=await call('POST','/api/auth/login',{body:{email:'someone-else@test.com',password:'wrong'}});
    assert.strictEqual(other.status,400);
});

test('a malformed id is a clean 400',async()=>{
    const res=await new Promise(resolve=>{
        const r={status(c){ this.code=c; return this; },json(body){ resolve({code:this.code,body}); }};
        checkObjectId('Player')({},r,()=>resolve({code:200}),'not-an-id');
    });
    assert.strictEqual(res.code,400);
    assert.match(res.body.message,/player id isn't valid/);
});

test('in production, crash details are dropped from 500 replies',async()=>{
    const before=process.env.NODE_ENV;
    process.env.NODE_ENV='production';
    const sent=[];
    const res={statusCode:500,json(body){ sent.push(body); return this; }};
    hideServerErrors({},res,()=>{});
    res.json({message:'Server error',error:'E11000 duplicate key in bidzy.users'});
    process.env.NODE_ENV=before;
    assert.deepStrictEqual(sent,[{message:'Server error'}]);
});

test('a host cannot mark a player sold, change his room or his order by sending those fields',async()=>{
    const reg=await call('POST','/api/auth/register',{body:{name:'Host',email:'host@test.com',password:'secret123'}});
    assert.strictEqual(reg.status,201);
    const token=reg.body.token;
    const room=(await call('POST','/api/rooms',{token,body:{name:'Mass assignment'}})).body.room;
    const sets=(await call('GET',`/api/rooms/${room._id}/sets`,{token})).body;

    const created=await call('POST',`/api/rooms/${room._id}/players`,{token,body:{
        name:'Sneaky',role:'Batsman',country:'India',basePrice:20,set:sets[0]._id,
        status:'sold',soldPrice:1,order:-5,room:new mongoose.Types.ObjectId().toString()
    }});
    assert.strictEqual(created.status,201);
    assert.strictEqual(created.body.player.status,'pending');
    assert.ok(!created.body.player.soldPrice,'the soldPrice we sent is ignored');
    assert.strictEqual(String(created.body.player.room),String(room._id));
    assert.ok(created.body.player.order>0);

    const id=created.body.player._id;
    const updated=await call('PATCH',`/api/rooms/${room._id}/players/${id}`,{token,body:{name:'Renamed',status:'sold',soldPrice:999}});
    assert.strictEqual(updated.status,200);
    assert.strictEqual(updated.body.player.name,'Renamed');
    assert.strictEqual(updated.body.player.status,'pending');

    const badId=await call('PATCH',`/api/rooms/${room._id}/players/not-an-id`,{token,body:{name:'X'}});
    assert.strictEqual(badId.status,400);

    //set names must be text
    const badSet=await call('POST',`/api/rooms/${room._id}/sets`,{token,body:{name:{$gt:''}}});
    assert.strictEqual(badSet.status,400);
    const badOrder=await call('PATCH',`/api/rooms/${room._id}/sets/reorder`,{token,body:{orderedSetIds:'nope'}});
    assert.strictEqual(badOrder.status,400);
});
