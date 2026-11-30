// Unit tests for the "waking up the server" tracker. Run with: npm test (in client/)
import {test} from 'node:test'
import assert from 'node:assert'
import {createWakeTracker} from '../src/utils/wake.js'

// hand-cranked timers: run() fires everything that's still scheduled
const fakeTimers=()=>{
    const timers=new Map()
    let id=0
    return {
        setTimer:(fn)=>{ timers.set(++id,fn); return id },
        clearTimer:(t)=>{ timers.delete(t) },
        run:()=>{ const due=[...timers.values()]; timers.clear(); due.forEach(fn=>fn()) }
    }
}

test('wake: a quick request never shows the notice',()=>{
    const clock=fakeTimers()
    const wake=createWakeTracker(clock)
    const done=wake.track()
    done()
    clock.run()
    assert.strictEqual(wake.isWaking(),false)
})

test('wake: a slow request shows it until every slow request is done',()=>{
    const clock=fakeTimers()
    const wake=createWakeTracker(clock)
    let changes=0
    wake.subscribe(()=>changes++)
    const first=wake.track()
    const second=wake.track()
    clock.run()
    assert.strictEqual(wake.isWaking(),true)
    first()
    assert.strictEqual(wake.isWaking(),true)
    second()
    second() // finishing twice changes nothing
    assert.strictEqual(wake.isWaking(),false)
    assert.strictEqual(changes,2) // on once, off once
})
