// Forgot password, over real HTTP and a real socket. Uses its own database (bidzy_test_reset). Run with: npm test
const path=require('path');
require('dotenv').config({path:path.join(__dirname,'..','.env'),quiet:true});
//never send a real email from a test, whatever is in .env
delete process.env.BREVO_API_KEY;
delete process.env.MAIL_FROM;
process.env.CLIENT_ORIGIN='https://bidzy.test,http://localhost:5173';
const {test,before,after,afterEach,mock}=require('node:test');
const assert=require('node:assert');
const http=require('http');
const mongoose=require('mongoose');
const {io:connect}=require('socket.io-client');
const socketConfig=require('../config/socket');
const createApp=require('../app');
const {autoAdvanceTimer}=require('../controllers/auctionController');
const {sendEmail}=require('../utils/mailer');
const User=require('../models/User');

const TEST_DB='bidzy_test_reset';
let server,base,printed=[];

const post=async(url,body,headers={})=>{
    const res=await fetch(base+'/api/auth'+url,{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)});
    return {status:res.status,body:await res.json()};
};
const me=async(token)=>{
    const res=await fetch(base+'/api/users/me',{headers:{Authorization:'Bearer '+token}});
    return {status:res.status,body:await res.json()};
};
const signUp=async(name)=>(await post('/register',{name,email:`${name}@reset.test`,password:'old-pass'})).body.token;
const until=async(check)=>{
    for(let i=0;i<100;i++){
        const found=check();
        if(found) return found;
        await new Promise(r=>setTimeout(r,50));
    }
    assert.fail('timed out');
};
//ask for a link and read it from the email printed in the terminal
const getLink=async(name,headers)=>{
    printed=[];
    const r=await post('/forgot',{email:`${name}@reset.test`},headers);
    assert.strictEqual(r.status,200,r.body.message);
    return until(()=>printed.join('\n').match(/https?:\S+\/reset#\S+/)?.[0]);
};
const tokenOf=(link)=>link.split('#')[1];

before(async()=>{
    clearInterval(autoAdvanceTimer);
    mock.method(console,'log',(...args)=>printed.push(args.join(' ')));
    await mongoose.connect(process.env.MONGO_URI,{dbName:TEST_DB});
    assert.strictEqual(mongoose.connection.name,TEST_DB,'refusing to run outside the test database');
    await User.deleteMany({});
    await User.syncIndexes();
    server=http.createServer(createApp());
    socketConfig.init(server);
    await new Promise(r=>server.listen(0,r));
    base=`http://127.0.0.1:${server.address().port}`;
});
afterEach(()=>{ printed=[]; });
after(async()=>{
    socketConfig.getIO().close();
    server.closeAllConnections();
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
});

test('the whole way round: new password works, old one and old logins stop, and the link is used up',async()=>{
    const old=await signUp('asha');
    //an open page on another device
    const page=connect(base,{auth:{token:old},reconnection:false});
    await new Promise((yes,no)=>{ page.on('connect',yes); page.on('connect_error',no); });
    const hungUp=new Promise(r=>page.on('disconnect',r));

    const link=await getLink('asha',{Origin:'https://evil.test','X-Forwarded-Host':'evil.test'});
    assert.ok(link.startsWith('https://bidzy.test/reset#'),'the link always goes to our own site');
    const raw=await User.collection.findOne({email:'asha@reset.test'});
    assert.ok(!JSON.stringify(raw).includes(tokenOf(link)),'only a hash is stored');

    const r=await post('/reset',{token:tokenOf(link),password:'new-pass'});
    assert.strictEqual(r.status,200,r.body.message);
    assert.strictEqual((await me(r.body.token)).status,200,'this device is logged in');
    assert.strictEqual((await me(old)).status,401,'the old login is out');
    await hungUp;
    const back=connect(base,{auth:{token:old},reconnection:false,forceNew:true});
    const refused=await new Promise(r=>{ back.on('connect_error',e=>r(e.message)); back.on('connect',()=>r('let in')); });
    back.close();
    assert.match(refused,/password was changed/i);

    assert.strictEqual((await post('/login',{email:'asha@reset.test',password:'old-pass'})).status,400);
    const login=await post('/login',{email:'asha@reset.test',password:'new-pass'});
    assert.strictEqual(login.status,200);
    const mine=await me(login.body.token);
    assert.strictEqual(mine.status,200,'a fresh login after a reset works');
    for(const field of ['password','tokenVersion','resetTokenHash','resetExpiresAt']) assert.ok(!(field in mine.body),`${field} stays on the server`);
    assert.strictEqual((await post('/reset',{token:tokenOf(link),password:'third-pass'})).status,400,'a link works once');
});

test('five taps on one link at once: exactly one goes through',async()=>{
    await signUp('ravi');
    const token=tokenOf(await getLink('ravi'));
    const all=await Promise.all([1,2,3,4,5].map(n=>post('/reset',{token,password:'pass-num-'+n})));
    assert.strictEqual(all.filter(r=>r.status===200).length,1);
});

test('an expired link, an older link and made-up links are refused',async()=>{
    await signUp('meera');
    const first=tokenOf(await getLink('meera'));
    const second=tokenOf(await getLink('meera'));
    assert.strictEqual((await post('/reset',{token:first,password:'new-pass'})).status,400,'a newer link replaces the older one');
    await User.updateOne({email:'meera@reset.test'},{resetExpiresAt:new Date(Date.now()-1000)});
    assert.strictEqual((await post('/reset',{token:second,password:'new-pass'})).status,400,'expired');
    for(const token of ['','nope',undefined,null,{$ne:null}]) assert.strictEqual((await post('/reset',{token,password:'new-pass'})).status,400);
    assert.strictEqual((await post('/login',{email:'meera@reset.test',password:'old-pass'})).status,200,'nothing changed');
});

test('a short password is refused and does not use up the link',async()=>{
    await signUp('kiran');
    const token=tokenOf(await getLink('kiran'));
    assert.strictEqual((await post('/reset',{token,password:'123'})).status,400);
    assert.strictEqual((await post('/reset',{token,password:'new-pass'})).status,200);
});

test('an unknown email gets the same answer and no email; one address gets 3 emails at most',async()=>{
    await signUp('zoya');
    const known=await post('/forgot',{email:' ZOYA@reset.test '});
    await until(()=>printed.length);
    printed=[];
    const unknown=await post('/forgot',{email:'nobody@reset.test'});
    assert.deepStrictEqual(unknown,known);
    await new Promise(r=>setTimeout(r,500));
    assert.strictEqual(printed.length,0);
    assert.strictEqual((await post('/forgot',{email:{$gt:''}})).status,400);
    assert.strictEqual((await post('/forgot',{email:'not-an-email'})).status,400);
    await post('/forgot',{email:'nobody@reset.test'});
    await post('/forgot',{email:'nobody@reset.test'});
    assert.strictEqual((await post('/forgot',{email:'nobody@reset.test'})).status,429);
});

test('email: goes to Brevo when set up, a refusal is an error, and production never prints a link',async()=>{
    const mail={to:'a@reset.test',subject:'Hi',text:'SECRET-LINK',html:'<p>Hi</p>'};
    process.env.NODE_ENV='production';
    try{
        await assert.rejects(sendEmail(mail),/not set up/);
        assert.ok(!printed.join().includes('SECRET-LINK'));
        process.env.BREVO_API_KEY='test-key';
        process.env.MAIL_FROM='bidzy@reset.test';
        const calls=[];
        const fake=mock.method(global,'fetch',async(url,options)=>{ calls.push({url,options}); return new Response('{}',{status:calls.length===1 ? 201 : 401}); });
        try{
            await sendEmail(mail);
            const body=JSON.parse(calls[0].options.body);
            assert.deepStrictEqual([body.sender.email,body.to[0].email,body.textContent],['bidzy@reset.test','a@reset.test','SECRET-LINK']);
            await assert.rejects(sendEmail(mail),/Brevo said 401/);
        }
        finally{ fake.mock.restore(); }
    }
    finally{
        delete process.env.NODE_ENV; delete process.env.BREVO_API_KEY; delete process.env.MAIL_FROM;
    }
});
