import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pureCircuits} from '../contracts/midnight/runtime/index.js';
import {verifyMidnightOpening} from '../server/midnight.mjs';
import {issueChallenge} from '../server/cardano.mjs';

const hex=bytes=>Buffer.from(bytes).toString('hex');
test('compiled Compact runtime verifies the genuine persistent commitment',async()=>{
 const address=new Uint8Array(32).fill(3),secret=new Uint8Array(32).fill(7);
 const key=pureCircuits.bidderKey(address,secret),salt=pureCircuits.bidderSalt(address,secret);
 assert.notEqual(hex(key),hex(salt));
 const commitment=hex(pureCircuits.openingCommitment(4750000n,salt));
 assert.equal(await verifyMidnightOpening(4750000,hex(salt),commitment),true);
 assert.equal(await verifyMidnightOpening(4750001,hex(salt),commitment),false);
});
test('Cardano SDK derives actual Preprod escrow and rejects the wrong payment network',async()=>{
 const m=await import('@meshsdk/core');
 const bp=JSON.parse(readFileSync('contracts/cardano/plutus.json','utf8'));
 const script=bp.validators.find(v=>v.title.endsWith('.spend'));
 const addr=m.serializePlutusScript({code:script.compiledCode,version:'V3'},undefined,0).address;
 assert.match(addr,/^addr_test1/);
 const prior=process.env.CARDANO_PREPROD;process.env.CARDANO_PREPROD='1';
 try{
  const t={id:'t',chain:{state:{finalized:true}},award:{vendor:'supplier'}};
  const a={role:'Authority',username:'admin'};
  const challenge=await issueChallenge(t,a,'60'+'11'.repeat(28));
  assert.match(challenge.message,/addr_test1/);
  await assert.rejects(issueChallenge(t,a,'61'+'11'.repeat(28)),/Only testnet/);
  await assert.rejects(issueChallenge(t,{role:'Vendor',username:'other'},'60'+'11'.repeat(28)),/winning vendor/);
 }finally{if(prior===undefined)delete process.env.CARDANO_PREPROD;else process.env.CARDANO_PREPROD=prior;}
});
