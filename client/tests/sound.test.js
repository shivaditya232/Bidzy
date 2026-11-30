// Unit tests for which sound plays when. Run with: npm test (in client/)
import {test} from 'node:test'
import assert from 'node:assert'
import {bidCue,finishCue,tickDue} from '../src/utils/soundCues.js'

test('sound: your bid, a rival bid, and being knocked off the top',()=>{
    assert.strictEqual(bidCue({bidderId:'me',myId:'me',previousLeaderId:'csk'}),'mine')
    assert.strictEqual(bidCue({bidderId:'csk',myId:'me',previousLeaderId:'me'}),'outbid')
    assert.strictEqual(bidCue({bidderId:'csk',myId:'me',previousLeaderId:'rcb'}),'rival')
    assert.strictEqual(bidCue({bidderId:'csk',myId:'me',previousLeaderId:''}),'rival')
    // the host isn't bidding: every bid is a rival's
    assert.strictEqual(bidCue({bidderId:'csk',myId:null,previousLeaderId:'rcb'}),'rival')
})

test('sound: sold to you, sold to another team, unsold',()=>{
    assert.strictEqual(finishCue({status:'sold',soldTo:'me',myId:'me'}),'won')
    assert.strictEqual(finishCue({status:'sold',soldTo:'csk',myId:'me'}),'sold')
    assert.strictEqual(finishCue({status:'unsold',myId:'me'}),'unsold')
    assert.strictEqual(finishCue({status:'sold',soldTo:'csk',myId:null}),'sold')
})

test('sound: the clock ticks once a second in the last 3, and a bid restarts the count',()=>{
    const endsAt='t1'
    assert.strictEqual(tickDue({msLeft:3400,endsAt,last:null}),null)
    assert.strictEqual(tickDue({msLeft:2950,endsAt,last:null}),3)
    assert.strictEqual(tickDue({msLeft:2600,endsAt,last:{endsAt,second:3}}),null)
    assert.strictEqual(tickDue({msLeft:1900,endsAt,last:{endsAt,second:3}}),2)
    assert.strictEqual(tickDue({msLeft:400,endsAt,last:{endsAt,second:2}}),1)
    assert.strictEqual(tickDue({msLeft:0,endsAt,last:{endsAt,second:1}}),null)
    // a new bid: new endsAt, so 3 ticks again
    assert.strictEqual(tickDue({msLeft:2800,endsAt:'t2',last:{endsAt,second:1}}),3)
    assert.strictEqual(tickDue({msLeft:2000,endsAt:null,last:null}),null)
})
