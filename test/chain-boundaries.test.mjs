import test from 'node:test';
import assert from 'node:assert/strict';
import {createTender,publicView} from '../server/domain.mjs';
import {milestoneAmounts} from '../server/cardano.mjs';
import {chooseCandidate} from '../server/midnight.mjs';

test('escrow allocations preserve the exact total and award schedule',()=>{
 const t={award:{amount:7000000},milestones:[{amount:1400000},{amount:3500000},{amount:2100000}]};
 assert.deepEqual(milestoneAmounts(t,30),[6000000,15000000,9000000]);
 assert.throws(()=>milestoneAmounts(t,5),/at least 3/);
});
test('public escrow state excludes unsigned transactions and witnesses',()=>{
 const t=createTender({title:'Test tender',budget:5000000,bidSeconds:600,revealSeconds:600,mode:'preprod'},0);
 t.chain.cardano={wallets:{},funding:null,releases:[],pending:{kind:'fund',hash:'hash',unsigned:'private-unsigned',roles:['Authority'],signatures:{Authority:'private-witness'},lovelace:30000000}};
 const json=JSON.stringify(publicView(t));
 assert.ok(!json.includes('private-unsigned'));assert.ok(!json.includes('private-witness'));
 assert.deepEqual(publicView(t).chain.cardano.pending.signed,['Authority']);
});
test('nomination rejects missing or mismatched openings and uses registration order for ties',()=>{
 const bids=[{vendor:'a',chainKey:'a',chainCommitment:'ca',reveal:{amount:30}},{vendor:'b',chainKey:'b',chainCommitment:'cb',reveal:{amount:30}}];
 const state={commitments:{a:'ca',b:'cb'},registered:{a:2,b:1}};
 assert.equal(chooseCandidate({bids},state).vendor,'b');
 assert.throws(()=>chooseCandidate({bids:bids.slice(0,1)},state),/All on-chain/);
 assert.throws(()=>chooseCandidate({bids:[{...bids[0],chainCommitment:'different'},bids[1]]},state),/All on-chain/);
});
