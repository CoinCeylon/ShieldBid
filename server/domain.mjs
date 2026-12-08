import { createHash, randomUUID } from 'node:crypto';

export const commitment = (id, vendor, amount, nonce) =>
  createHash('sha256').update(JSON.stringify([id,vendor,amount,nonce])).digest('hex');

function require(condition, message) {
  if (!condition) throw new Error(message);
}
const text = (v, max=120) => typeof v==='string' && v.trim()===v && v.length>0 && v.length<=max;
const integer = (v,min,max) => Number.isSafeInteger(v) && v>=min && v<=max;
const hex = v => typeof v==='string' && /^[a-f0-9]{64}$/.test(v);
export function stage(t, now=Date.now()) {
  if(t.award) return t.milestones.every(m=>m.released) ? 'completed':'awarded';
  if(t.finalized) return 'closed';
  return now<t.deadline?'open':now<t.revealUntil?'reveal':'evaluation';
}
function event(t, action, now, detail) {
  const prev=t.audit.at(-1)?.hash ?? '0'.repeat(64);
  const entry={at:now,action,detail,prev};
  t.audit.push({...entry,hash:createHash('sha256').update(JSON.stringify(entry)).digest('hex')});
}
export function createTender(input, now=Date.now()) {
  const {title,budget,bidSeconds,revealSeconds}=input;
  require(text(title), 'Enter a tender title.');
  require(integer(budget,1,1_000_000_000),'Budget must be a positive whole LKR amount.');
  require(integer(bidSeconds,10,604800)&&integer(revealSeconds,10,604800),'Deadlines must be 10–604800 seconds.');
  const t={id:randomUUID(),title,budget,deadline:now+bidSeconds*1000,revealUntil:now+(bidSeconds+revealSeconds)*1000,bids:[],award:null,finalized:false,milestones:[],audit:[]};
  event(t,'Tender published',now,'Lowest valid revealed bid; ties resolved by commitment hash.');
  return t;
}
export function apply(t, action, input={}, now=Date.now()) {
  const s=stage(t,now);
  if(action==='commit'){
    require(s==='open','Bidding has closed.');
    require(text(input.vendor)&&hex(input.commitment),'Invalid vendor or commitment.');
    require(!t.bids.some(b=>b.vendor===input.vendor),'Vendor already submitted.');
    t.bids.push({vendor:input.vendor,commitment:input.commitment,reveal:null});
    event(t,'Bid sealed',now,input.commitment);
  } else if(action==='reveal'){
    require(s==='reveal','Not in the reveal window.');
    const b=t.bids.find(b=>b.vendor===input.vendor);
    require(b&&!b.reveal,'No unrevealed bid found.');
    require(integer(input.amount,1,t.budget)&&hex(input.nonce),'Invalid opening.');
    require(commitment(t.id,b.vendor,input.amount,input.nonce)===b.commitment,'Opening does not match commitment.');
    b.reveal={amount:input.amount};
    event(t,'Bid opening verified',now,b.commitment);
  } else if(action==='finalize'){
    require(s==='evaluation'||(s==='reveal'&&t.bids.length>0&&t.bids.every(b=>b.reveal)),'Wait until all bids open or the reveal window ends.');
    const winner=t.bids.filter(b=>b.reveal).sort((a,b)=>a.reveal.amount-b.reveal.amount||a.commitment.localeCompare(b.commitment))[0];
    t.finalized=true;
    if(winner){
      t.award={vendor:winner.vendor,amount:winner.reveal.amount,commitment:winner.commitment};
      const first=Math.floor(t.award.amount*0.2), second=Math.floor(t.award.amount*0.5);
      t.milestones=[{name:'Mobilization',amount:first},{name:'Delivery',amount:second},{name:'Handover',amount:t.award.amount-first-second}].map(m=>({...m,approved:false,released:false}));
    }
    event(t,'Tender finalized',now,t.award?.commitment??'No valid opening');
  } else if(action==='evidence'){
    require(s==='awarded'&&t.award.vendor===input.vendor,'Only the awarded vendor can submit evidence.');
    const m=t.milestones.find(m=>!m.released);
    require(m&&t.milestones.indexOf(m)===input.index&&!m.approved,'Evidence is only accepted for the current unapproved milestone.');
    require(text(input.description,500)&&hex(input.digest),'Provide an evidence description and SHA-256 digest.');
    m.evidence={description:input.description,digest:input.digest};
    event(t,'Milestone evidence submitted',now,input.digest);
  } else if(action==='approve'||action==='release'){
    require(s==='awarded','No active award.');
    const m=t.milestones.find(m=>!m.released);
    require(m&&t.milestones.indexOf(m)===input.index,'Milestones must be processed in order.');
    if(action==='approve'){
      require(!m.approved,'Milestone already approved.');
      require(m.evidence,'Milestone evidence required.');
      m.approved=true;
    } else {
      require(m.approved,'Independent approval required.');
      m.released=true;
    }
    event(t,action==='approve'?'Milestone approved':'Local settlement recorded',now,m.name);
  } else throw new Error('Unknown action.');
  return t;
}
export function publicView(t,now=Date.now()){
  return {...t,stage:stage(t,now),bids:t.bids.map(b=>({vendor:b.vendor,commitment:b.commitment,opened:!!b.reveal}))};
}
