// What a host may send for a player. Pure checks, no database. Run with: npm test
const {test}=require('node:test');
const assert=require('node:assert');
const {checkPlayer}=require('../utils/playerInput');

const good={name:'Test Player',role:'Batsman',country:'India',basePrice:20,set:'6b2bb094ed258b54efb496fd',stats:{runs:100,strikeRate:141.5}};

test('a normal player is fine, with or without stats and country',()=>{
    assert.strictEqual(checkPlayer(good),null);
    assert.strictEqual(checkPlayer({...good,stats:undefined,country:undefined}),null);
});

test('base price: whole numbers above 0 only',()=>{
    for(const basePrice of [-50,0,20.5,'abc','20',null,undefined,NaN]){
        assert.match(checkPlayer({...good,basePrice}),/whole number/,String(basePrice));
    }
});

test('name, role, set and stats are checked',()=>{
    assert.match(checkPlayer({...good,name:'  '}),/name/);
    assert.match(checkPlayer({...good,name:'L'.repeat(61)}),/60 characters/);
    assert.match(checkPlayer({...good,role:'Coach'}),/role/);
    assert.match(checkPlayer({...good,set:'zzz'}),/set/);
    assert.match(checkPlayer({...good,country:'x'.repeat(61)}),/Country/);
    assert.match(checkPlayer({...good,stats:{runs:-1}}),/Stats/);
    assert.match(checkPlayer(null),/missing/);
});

test('an edit checks only what was sent',()=>{
    assert.strictEqual(checkPlayer({basePrice:50},{partial:true}),null);
    assert.match(checkPlayer({name:''},{partial:true}),/name/);
    assert.match(checkPlayer({basePrice:-1},{partial:true}),/whole number/);
});
