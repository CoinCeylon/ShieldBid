import test from 'node:test';
import assert from 'node:assert/strict';
import {createTender,apply,commitment,publicView,stage} from '../server/domain.mjs';
const nonce='a'.repeat(64), other='b'.repeat(64);
const setup=()=>createTender({title:'Renovation',budget:5000000,bidSeconds:10,revealSeconds:10},0);
test('sealed submission, timed opening, deterministic award and sequential settlement',()=>{
 const t=setup();
 for(const [vendor,amount,salt] of [['A',4900000,nonce],['B',4750000,other]])apply(t,'commit',{vendor,commitment:commitment(t.id,vendor,amount,salt)},1);
 assert.equal(publicView(t,1).bids[0].opened,false);
 assert.ok(!JSON.stringify(publicView(t,1)).includes('4900000'));
 assert.throws(()=>apply(t,'reveal',{vendor:'A',amount:4900000,nonce},2),/window/);
 assert.throws(()=>apply(t,'commit',{vendor:'C',commitment:nonce},10000),/closed/);
 assert.throws(()=>apply(t,'reveal',{vendor:'A',amount:100,nonce},10001),/match/);
 apply(t,'reveal',{vendor:'A',amount:4900000,nonce},10001);
 assert.throws(()=>apply(t,'finalize',{},10001),/Wait/);
 apply(t,'reveal',{vendor:'B',amount:4750000,nonce:other},10001);
 apply(t,'finalize',{},10001);
 assert.equal(t.award.vendor,'B');assert.equal(t.award.amount,4750000);
 assert.ok(!JSON.stringify(publicView(t)).includes('4900000'));
 assert.throws(()=>apply(t,'release',{index:0},10002),/approval/);
 assert.throws(()=>apply(t,'approve',{index:1},10002),/order/);
 assert.throws(()=>apply(t,'approve',{index:0},10002),/evidence/); for(let index=0;index<3;index++){apply(t,'evidence',{index,vendor:'B',description:'Site report',digest:nonce},10002);apply(t,'approve',{index},10002);apply(t,'release',{index},10002);}
 assert.equal(stage(t,10003),'completed');assert.equal(t.milestones.reduce((sum,m)=>sum+m.amount,0),4750000);
 assert.throws(()=>apply(t,'release',{index:2},10003),/active/);
});
test('duplicate and non-reveal handling',()=>{
 const t=setup();
 apply(t,'commit',{vendor:'A',commitment:nonce},1);
 assert.throws(()=>apply(t,'commit',{vendor:'A',commitment:other},2),/already/);
 apply(t,'finalize',{},20000);
 assert.equal(stage(t,20000),'closed');assert.equal(t.award,null);
});
