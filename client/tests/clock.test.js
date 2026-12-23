import { test } from 'node:test'
import assert from 'node:assert'
import { nextOffset, timeLeft } from '../src/utils/clock.js'

test('a device 20 s fast is corrected back to the server clock',()=>{
    const server=1_000_000
    const device=server+20_000
    const offset=nextOffset(null,server,device)
    assert.strictEqual(device+offset,server)
    assert.strictEqual(timeLeft(server+15_000,device+offset,15_000),15_000)
})

test('the quickest message wins; a slow one does not make the clock worse',()=>{
    let offset=nextOffset(null,1000,1300)  // took 300 ms
    offset=nextOffset(offset,2000,2050)    // took 50 ms: better
    assert.strictEqual(offset,-50)
    offset=nextOffset(offset,3000,3900)    // took 900 ms: ignored
    assert.strictEqual(offset,-50)
})

test('a device clock changed halfway is picked up',()=>{
    assert.strictEqual(nextOffset(-50,10_000,70_000),-60_000)
})

test('no server time: nothing changes',()=>{
    assert.strictEqual(nextOffset(null,undefined,5),0)
    assert.strictEqual(nextOffset(-50,undefined,5),-50)
})

test('time left stays between 0 and a full timer',()=>{
    assert.strictEqual(timeLeft(null,0,15_000),0)
    assert.strictEqual(timeLeft(1000,5000,15_000),0)
    assert.strictEqual(timeLeft(18_000,0,15_000),15_000)
    assert.strictEqual(timeLeft(new Date(9000).toISOString(),0,15_000),9000)
})
