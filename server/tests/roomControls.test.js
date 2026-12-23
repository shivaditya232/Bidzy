// Leave, remove, switch, end early and delete, over real HTTP (batch: room controls).
// Uses its own database (bidzy_test_controls). Run with: npm test
const path=require('path');
require('dotenv').config({path:path.join(__dirname,'..','.env'),quiet:true});
const {test,before,after}=require('node:test');
const assert=require('node:assert');
const http=require('http');
const mongoose=require('mongoose');
require('../config/socket').init(http.createServer());
const createApp=require('../app');
const {autoAdvanceTimer,finalizeAndAdvance}=require('../controllers/auctionController');
const User=require('../models/User');
const Room=require('../models/Room');
const Membership=require('../models/Membership');
const Set=require('../models/Set');
const Player=require('../models/Player');
const AuctionSession=require('../models/AuctionSession');
const AuctionRound=require('../models/AuctionRound');
const Bid=require('../models/Bid');
const jwt=require('jsonwebtoken');

const TEST_DB='bidzy_test_controls';
const MODELS=[User,Room,Membership,Set,Player,AuctionSession,AuctionRound,Bid];
let server,base,host,a,b,c;

const call=async(who,method,url,body)=>{
    const res=await fetch(base+url,{
        method,
        headers:{Authorization:`Bearer ${who.token}`,...(body ? {'Content-Type':'application/json'} : {})},
        body:body ? JSON.stringify(body) : undefined
    });
    return {status:res.status,body:await res.json()};
};
const makeUser=async(name)=>{
    const user=await User.create({name,email:`${name}@controls.test`,password:'x'});
    return {id:user._id,token:jwt.sign({id:user._id},process.env.JWT_SECRET)};
};
//a room with these people in it: [[user,franchise],...]
const makeRoom=async(teams,type='ipl')=>{
    const {body}=await call(host,'POST','/api/rooms',{name:'Controls',type});
    const room=body.room;
    for(const [user,franchise] of teams){
        const joined=await call(user,'POST','/api/rooms/join',type==='ipl' ? {inviteCode:room.inviteCode,franchise} : {inviteCode:room.inviteCode,teamName:franchise,color:'#112233'});
        assert.strictEqual(joined.status,201,joined.body.message);
    }
    return {room,url:`/api/rooms/${room._id}`};
};
const addPlayers=async(url,names)=>{
    const sets=(await call(host,'GET',url+'/sets')).body;
    for(const name of names) assert.strictEqual((await call(host,'POST',url+'/players',{name,role:'Batsman',basePrice:20,set:sets[0]._id})).status,201);
};
const teamCount=async(room)=>(await Room.findById(room._id)).teamCount;

before(async()=>{
    clearInterval(autoAdvanceTimer);
    await mongoose.connect(process.env.MONGO_URI,{dbName:TEST_DB});
    assert.strictEqual(mongoose.connection.name,TEST_DB,'refusing to run outside the test database');
    await Promise.all(MODELS.map(m=>m.deleteMany({})));
    await Promise.all([User,Room,Membership,Set].map(m=>m.syncIndexes()));
    server=http.createServer(createApp());
    await new Promise(r=>server.listen(0,r));
    base=`http://127.0.0.1:${server.address().port}`;
    [host,a,b,c]=await Promise.all(['host','a','b','c'].map(makeUser));
});

after(async()=>{
    server.closeAllConnections();
    await new Promise(r=>server.close(r));
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
});

test('leaving frees the slot and the franchise; a double tap counts once',async()=>{
    const {room,url}=await makeRoom([[a,'MI'],[b,'CSK']]);
    const taps=await Promise.all([1,2,3].map(()=>call(a,'DELETE',url+'/members/me')));
    assert.ok(taps.some(r=>r.status===200));
    assert.ok(taps.every(r=>[200,403].includes(r.status)),taps.map(r=>r.status).join());
    assert.strictEqual(await teamCount(room),1);
    assert.strictEqual((await call(a,'GET',url)).status,403,'no longer a member');
    assert.strictEqual((await call(c,'POST','/api/rooms/join',{inviteCode:room.inviteCode,franchise:'MI'})).status,201,'MI is free again');
    assert.strictEqual(await teamCount(room),2);
});

test('the host removes a team; teams and outsiders cannot; the host cannot leave',async()=>{
    const {room,url}=await makeRoom([[a,'MI'],[b,'CSK']]);
    const members=(await call(host,'GET',url+'/members')).body;
    const csk=members.find(m=>m.franchise==='CSK');
    assert.strictEqual((await call(a,'DELETE',`${url}/members/${csk._id}`)).status,403);
    assert.strictEqual((await call(c,'DELETE',`${url}/members/${csk._id}`)).status,403);
    assert.strictEqual((await call(host,'DELETE',url+'/members/me')).status,403);
    assert.strictEqual((await call(host,'DELETE',`${url}/members/${csk._id}`)).status,200);
    assert.strictEqual((await call(host,'DELETE',`${url}/members/${csk._id}`)).status,404);
    assert.strictEqual((await call(host,'DELETE',`${url}/members/nonsense`)).status,404);
    assert.strictEqual(await teamCount(room),1);
    const hostMember=await Membership.findOne({room:room._id,role:'host'});
    assert.strictEqual((await call(host,'DELETE',`${url}/members/${hostMember._id}`)).status,404,'the host is not a team');
});

test('switching franchise: free ones only, and the old one opens up',async()=>{
    const {url}=await makeRoom([[a,'MI'],[b,'CSK']]);
    assert.match((await call(a,'PATCH',url+'/members/me',{franchise:'CSK'})).body.message,/already taken/);
    assert.strictEqual((await call(a,'PATCH',url+'/members/me',{franchise:'XXX'})).status,400);
    const ok=await call(a,'PATCH',url+'/members/me',{franchise:'RCB',purseRemaining:999999});
    assert.strictEqual(ok.status,200);
    assert.strictEqual(ok.body.member.franchise,'RCB');
    assert.match(ok.body.member.teamName,/Bengaluru/);
    assert.strictEqual(ok.body.member.purseRemaining,12000,'only the identity changes');
    assert.strictEqual((await call(b,'PATCH',url+'/members/me',{franchise:'MI'})).status,200,'MI opened up');
});

test('custom rooms: a new name and colour, no clashes',async()=>{
    const {url}=await makeRoom([[a,'Lions'],[b,'Tigers']],'custom');
    assert.match((await call(a,'PATCH',url+'/members/me',{teamName:'tigers',color:'#445566'})).body.message,/name is already taken/);
    const ok=await call(a,'PATCH',url+'/members/me',{teamName:'Bears',color:'#445566'});
    assert.deepStrictEqual([ok.body.member.teamName,ok.body.member.color],['Bears','#445566']);
});

test('starting needs 2 teams and a finished player pack',async()=>{
    const {room,url}=await makeRoom([[a,'MI']]);
    await addPlayers(url,['One']);
    assert.match((await call(host,'POST',url+'/auction/start')).body.message,/at least 2 teams/);
    await call(b,'POST','/api/rooms/join',{inviteCode:room.inviteCode,franchise:'CSK'});
    await Room.updateOne({_id:room._id},{$set:{packLoadingUntil:new Date(Date.now()+30000)}});
    assert.match((await call(host,'POST',url+'/auction/start')).body.message,/still being loaded/);
    assert.match((await call(host,'DELETE',url)).body.message,/still being loaded/);
    await Room.updateOne({_id:room._id},{$set:{packLoadingUntil:null}});
    assert.strictEqual((await call(host,'POST',url+'/auction/start')).status,200);
});

test('live: teams are locked, ending early finishes this player and skips the rest',async()=>{
    const {room,url}=await makeRoom([[a,'MI'],[b,'CSK']]);
    assert.strictEqual((await call(host,'POST',url+'/auction/end')).status,400,'nothing to end yet');
    await addPlayers(url,['One','Two','Three']);
    await call(host,'PATCH',url+'/settings',{rules:{squadMin:1,overseasMin:0}});
    await call(host,'POST',url+'/auction/start');

    const members=(await call(host,'GET',url+'/members')).body;
    assert.strictEqual((await call(a,'DELETE',url+'/members/me')).status,409);
    assert.strictEqual((await call(a,'PATCH',url+'/members/me',{franchise:'RCB'})).status,409);
    assert.strictEqual((await call(host,'DELETE',`${url}/members/${members[0]._id}`)).status,409);
    assert.match((await call(host,'DELETE',url)).body.message,/End the auction first/);
    assert.strictEqual(await teamCount(room),2,'nothing changed');

    const up=(await call(a,'GET',url+'/auction')).body.populatedSession.currentPlayer;
    assert.strictEqual((await call(a,'POST',url+'/auction/bid',{playerId:up._id,amount:25})).status,200);
    assert.strictEqual((await call(a,'POST',url+'/auction/end')).status,403,'host only');
    const ended=await call(host,'POST',url+'/auction/end');
    assert.strictEqual(ended.body.skipped,2);
    //the player up now can still be bid on
    assert.strictEqual((await call(b,'POST',url+'/auction/bid',{playerId:up._id,amount:30})).status,200);

    await AuctionSession.updateOne({room:room._id},{$set:{timerEndsAt:new Date(Date.now()-1000)}});
    await finalizeAndAdvance(room._id);
    assert.strictEqual((await Room.findById(room._id)).status,'ended');
    const players=await Player.find({room:room._id}).sort({order:1});
    assert.deepStrictEqual(players.map(p=>p.status),['sold','unsold','unsold']);
    assert.strictEqual(players[0].soldPrice,30);
});

test('deleting a room takes everything in it, and only that room',async()=>{
    const keep=await makeRoom([[a,'MI']]);
    const {room,url}=await makeRoom([[a,'MI'],[b,'CSK']]);
    await addPlayers(url,['One']);
    await AuctionRound.create({room:room._id,results:[]});
    assert.strictEqual((await call(a,'DELETE',url)).status,403,'teams cannot');
    assert.strictEqual((await call(host,'DELETE',url)).status,200);
    for(const model of [Membership,Player,Set,AuctionSession,AuctionRound,Bid]){
        assert.strictEqual(await model.countDocuments({room:room._id}),0,model.modelName);
    }
    assert.strictEqual((await call(a,'GET',url)).status,404);
    assert.strictEqual((await call(c,'POST','/api/rooms/join',{inviteCode:room.inviteCode,franchise:'RCB'})).status,404);
    assert.strictEqual((await call(a,'GET',keep.url)).status,200,'the other room is untouched');
    assert.ok(await Set.countDocuments({room:keep.room._id})>0);
});

test('joining while the host deletes the room: in or out, never a crash or a leftover',async()=>{
    for(let i=0;i<4;i++){
        const {room,url}=await makeRoom([]);
        const [,...joins]=await Promise.all([
            call(host,'DELETE',url),
            call(a,'POST','/api/rooms/join',{inviteCode:room.inviteCode,franchise:'MI'}),
            call(b,'POST','/api/rooms/join',{inviteCode:room.inviteCode,franchise:'CSK'})
        ]);
        assert.ok(joins.every(r=>[201,404].includes(r.status)),joins.map(r=>r.status+' '+r.body.message).join());
        assert.strictEqual(await Membership.countDocuments({room:room._id}),0,'nothing left behind');
    }
});
