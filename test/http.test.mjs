import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {resolve} from 'node:path';
import {randomBytes} from 'node:crypto';
import {setTimeout as sleep} from 'node:timers/promises';
import {commitment} from '../server/domain.mjs';

test('authenticated HTTP workflow enforces roles, deadlines and evidence',async()=>{
 const dir=mkdtempSync(resolve('data-test-'));
 const password=randomBytes(24).toString('hex');
 const child=spawn(process.execPath,['server/index.mjs'],{env:{...process.env,AUTH_BOOTSTRAP_PASSWORD:password,COOKIE_SECURE:'0',DATA_DIR:dir,PORT:'0',HOST:'127.0.0.1'},stdio:['ignore','pipe','pipe']});
 try{
  const port=await new Promise((resolve,reject)=>{
   const timeout=setTimeout(()=>reject(new Error('Server startup timed out')),10000);
   child.once('error',reject);
   child.once('exit',code=>reject(new Error('Server exited '+code)));
   child.stdout.on('data',chunk=>{const m=String(chunk).match(/port (\d+)/);if(m){clearTimeout(timeout);resolve(m[1]);}});
  });
  const base='http://127.0.0.1:'+port;
  const call=async(path,input,cookie)=>{
   const headers={};if(cookie)headers.Cookie=cookie;
   if(input)headers['Content-Type']='application/json';
   const response=await fetch(base+'/api/'+path,{method:input?'POST':'GET',headers,...(input?{body:JSON.stringify(input)}:{})});
   return [response.status,await response.json(),response.headers.get('set-cookie')?.split(';')[0]];
  };
  assert.equal((await call('health'))[0],200);
  assert.equal((await call('tenders'))[0],401);
  const [loginStatus,,admin]=await call('login',{username:'admin',password});
  assert.equal(loginStatus,200);
  for(const [username,role] of [['supplier-a','Vendor'],['verifier-a','Verifier'],['auditor-a','Auditor']]){
   assert.equal((await call('accounts',{username,password,role,organization:username},admin))[0],201);
  }
  const [, ,supplier]=await call('login',{username:'supplier-a',password});
  const [, ,verifier]=await call('login',{username:'verifier-a',password});
  const [, ,auditor]=await call('login',{username:'auditor-a',password});
  const payload={title:'HTTP renovation',budget:5000000,bidSeconds:10,revealSeconds:60};
  assert.equal((await call('tenders',payload,supplier))[0],403);
  assert.equal((await call('accounts',undefined,auditor))[0],403);
  const [status,t]=await call('tenders',payload,admin);
  assert.equal(status,201);
  const path='tenders/'+t.id+'/',nonce='f'.repeat(64),amount=4750000,vendor='supplier-a';
  const digest=commitment(t.id,vendor,amount,nonce);
  assert.equal((await call(path+'commit',{vendor,commitment:digest},admin))[0],403);
  const [commitStatus,committed]=await call(path+'commit',{vendor:'spoofed',commitment:digest},supplier);
  assert.equal(commitStatus,200);assert.equal(committed.bids[0].vendor,vendor);
  assert.equal((await call(path+'reveal',{vendor,amount,nonce},supplier))[0],400);
  assert.ok(!JSON.stringify((await call('tenders',undefined,auditor))[1]).includes(String(amount)));
  await sleep(Math.max(0,t.deadline-Date.now())+50);
  assert.equal((await call(path+'reveal',{vendor,amount,nonce},supplier))[0],200);
  assert.equal((await call(path+'finalize',{},supplier))[0],403);
  const [awardStatus,awarded]=await call(path+'finalize',{},admin);
  assert.equal(awardStatus,200);assert.equal(awarded.award.amount,amount);
  assert.equal((await call(path+'approve',{index:0},verifier))[0],400);
  assert.equal((await call(path+'release',{index:0},admin))[0],400);
  const evidence={index:0,description:'Site report',digest:'c'.repeat(64)};
  assert.equal((await call(path+'evidence',evidence,admin))[0],403);
  assert.equal((await call(path+'evidence',evidence,supplier))[0],200);
  assert.equal((await call(path+'approve',{index:0},supplier))[0],403);
  assert.equal((await call(path+'approve',{index:0},verifier))[0],200);
  assert.equal((await call(path+'release',{index:0},verifier))[0],403);
  assert.equal((await call(path+'release',{index:0},admin))[0],200);
  assert.equal((await call(path+'release',{index:0},admin))[0],400);
  assert.equal((await call('logout',{},admin))[0],200);
  assert.equal((await call('session',undefined,admin))[0],401);
 }finally{
  child.kill();await new Promise(resolve=>{if(child.exitCode!==null||child.signalCode!==null)resolve();else child.once('exit',resolve);});
  rmSync(dir,{recursive:true,force:true});
 }
});
