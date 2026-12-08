import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {resolve} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
import {commitment} from '../server/domain.mjs';

test('HTTP tender path persists commitments and rejects early opening',async()=>{
 const dir=mkdtempSync(resolve('data-test-'));
 const child=spawn(process.execPath,['server/index.mjs'],{env:{...process.env,DATA_DIR:dir,PORT:'0',HOST:'127.0.0.1'},stdio:['ignore','pipe','pipe']});
 try{
  const port=await new Promise((resolve,reject)=>{
   const timeout=setTimeout(()=>reject(new Error('Server startup timed out')),5000);
   child.once('error',reject);child.once('exit',code=>reject(new Error('Server exited '+code)));
   child.stdout.on('data',chunk=>{const m=String(chunk).match(/port (\d+)/);if(m){clearTimeout(timeout);resolve(m[1]);}});
  });
  const base='http://127.0.0.1:'+port;
  const call=async(path,input)=>{const response=await fetch(base+'/api/'+path,input?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)}:undefined);return [response.status,await response.json()];};
  assert.equal((await call('health'))[0],200);
  const [status,t]=await call('tenders',{title:'HTTP renovation',budget:5000000,bidSeconds:10,revealSeconds:60});
  assert.equal(status,201);
  const path='tenders/'+t.id+'/',nonce='f'.repeat(64),amount=4750000,vendor='Supplier A';
  const digest=commitment(t.id,vendor,amount,nonce);
  assert.equal((await call(path+'commit',{vendor,commitment:digest}))[0],200);
  assert.equal((await call(path+'reveal',{vendor,amount,nonce}))[0],400);
  assert.ok(!JSON.stringify((await call('tenders'))[1]).includes(String(amount)));
  await sleep(Math.max(0,t.deadline-Date.now())+50);
  assert.equal((await call(path+'reveal',{vendor,amount,nonce}))[0],200);
  const [awardStatus,awarded]=await call(path+'finalize',{});
  assert.equal(awardStatus,200);assert.equal(awarded.award.amount,amount);
  assert.equal((await call(path+'release',{index:0}))[0],400);
  assert.equal((await call(path+'approve',{index:0}))[0],200);
  assert.equal((await call(path+'release',{index:0}))[0],200);
  assert.equal((await call(path+'release',{index:0}))[0],400);
 }finally{
  child.kill();await new Promise(resolve=>{if(child.exitCode!==null||child.signalCode!==null)resolve();else child.once('exit',resolve);});
  rmSync(dir,{recursive:true,force:true});
 }
});
