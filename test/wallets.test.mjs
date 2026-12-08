import test from 'node:test';
import assert from 'node:assert/strict';
import {connectCardano,connectMidnight} from '../src/wallets.ts';
const addr='00'+'ab'.repeat(56);
const cardano=(network=0,magic=1)=>({lace:{name:'Lace',enable:async options=>{
 assert.deepEqual(options,{extensions:[{cip:142}]});
 return {getNetworkId:async()=>network,cip142:{getNetworkMagic:async()=>magic},getChangeAddress:async()=>addr};
}}});
test('Cardano connector requires verified Preprod network',async()=>{
 assert.deepEqual(await connectCardano(cardano()),{chain:'Cardano',address:addr,network:'Preprod'});
 await assert.rejects(connectCardano(cardano(1,764824073)),/Preprod/);
 await assert.rejects(connectCardano(cardano(0,2)),/Preprod/);
 await assert.rejects(connectCardano({}),/Install Lace/);
});
test('Midnight connector enumerates wallet IDs and validates network address',async()=>{
 const address='mn_addr_preprod1example';
 const result=await connectMidnight({'dynamic-id':{name:'Lace',connect:async network=>{
  assert.equal(network,'preprod');
  return {getConnectionStatus:async()=>({status:'connected'}),getUnshieldedAddress:async()=>({unshieldedAddress:address})};
 }}});
 assert.deepEqual(result,{chain:'Midnight',address,network:'Preprod'});
 await assert.rejects(connectMidnight({}),/Install Lace/);
});
