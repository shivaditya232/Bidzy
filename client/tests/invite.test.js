// Unit tests for invite links. Run with: npm test (in client/)
import {test} from 'node:test'
import assert from 'node:assert'
import {inviteLink,saveInvite,readInvite,forgetInvite} from '../src/utils/invite.js'

test('invite: the link carries the code',()=>{
    assert.strictEqual(inviteLink('HB4C9X','https://bidzy.app'),'https://bidzy.app/join/HB4C9X')
})

test('invite: remembered until forgotten, and no storage is not a crash',()=>{
    const box={}
    globalThis.sessionStorage={setItem:(k,v)=>{ box[k]=v },getItem:k=>box[k]??null,removeItem:k=>{ delete box[k] }}
    assert.strictEqual(readInvite(),'')
    saveInvite('hb4c9x<script>')
    assert.strictEqual(readInvite(),'HB4C9X')
    forgetInvite()
    assert.strictEqual(readInvite(),'')
    globalThis.sessionStorage={setItem(){ throw new Error('blocked') },getItem(){ throw new Error('blocked') },removeItem(){ throw new Error('blocked') }}
    saveInvite('HB4C9X')
    assert.strictEqual(readInvite(),'')
    forgetInvite()
})
