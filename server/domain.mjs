import { createHash, randomUUID } from 'node:crypto';

export const commitment = (id, vendor, amount, nonce) =>
  createHash('sha256').update(JSON.stringify([id,vendor,amount,nonce])).digest('hex');

function require(condition, message) {
  if (!condition) throw new Error(message);
}
const text = (v, max=120) => typeof v==='string' && v.trim()===v && v.length>0 && v.length<=max;
const integer = (v,min,max) => Number.isSafeInteger(v) && v>=min && v<=max;
const hex = v => typeof v==='string' && /^[a-f0-9]{64}$/.test(v);
const defaultPlan=[{name:'Mobilization',percent:20},{name:'Delivery',percent:50},{name:'Handover',percent:30}];
function milestonePlan(input){
  const plan=input??defaultPlan;
  require(Array.isArray(plan)&&plan.length>=1&&plan.length<=8,'Provide 1–8 milestones.');
  require(plan.every(m=>m&&text(m.name,80)&&integer(m.percent,1,100)),'Invalid milestone name or percentage.');
  require(new Set(plan.map(m=>m.name.toLowerCase())).size===plan.length,'Milestone names must be distinct.');
  require(plan.reduce((sum,m)=>sum+m.percent,0)===100,'Milestone percentages must total 100.');
  return plan.map(({name,percent})=>({name,percent}));
}
function eligibility(t,vendor){return t.qualifications?.find(q=>q.vendor===vendor);}
function minimumBid(t){return Math.max(...(t.plan??defaultPlan).map(m=>Math.ceil(100/m.percent)));}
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
  const description=input.description??'', requirements=input.requirements??'', category=input.category??'General';
  const plan=milestonePlan(input.plan);
  require(typeof description==='string'&&description.length<=2000,'Description must be at most 2,000 characters.');
  require(typeof requirements==='string'&&requirements.length<=1500,'Requirements must be at most 1,500 characters.');
  require(text(category,60),'Invalid category.');
  require(text(title), 'Enter a tender title.');
  require(integer(budget,1,1_000_000_000),'Budget must be a positive whole LKR amount.');
  require(integer(bidSeconds,10,604800)&&integer(revealSeconds,10,604800),'Deadlines must be 10–604800 seconds.');
  require(budget>=Math.max(...plan.map(m=>Math.ceil(100/m.percent))),'Budget is too small for the milestone plan.');
  const t={id:randomUUID(),title,budget,description,requirements,category,plan,qualifications:[],chain:input.mode==='preprod'?{address:null,state:null}:null,createdAt:now,deadline:now+bidSeconds*1000,revealUntil:now+(bidSeconds+revealSeconds)*1000,bids:[],award:null,finalized:false,milestones:[],audit:[]};
  event(t,'Tender published',now,'Lowest valid revealed bid; ties resolved by commitment hash.');
  return t;
}
export function apply(t, action, input={}, now=Date.now()) {
  const s=stage(t,now);
  if(action==='qualify'){
    require(s==='open','Qualification window closed.');
    require(text(input.vendor)&&text(input.registration,120)&&text(input.statement,500)&&hex(input.digest),'Provide registration details, a qualification statement and an evidence fingerprint.');
    const existing=eligibility(t,input.vendor);
    require(!existing||existing.status==='rejected','Qualification already submitted.');
    const entry={vendor:input.vendor,registration:input.registration,statement:input.statement,digest:input.digest,status:'pending',...(input.chainKey?{chainKey:input.chainKey}:{})};
    t.qualifications=(t.qualifications??[]).filter(q=>q.vendor!==input.vendor);
    t.qualifications.push(entry);
    event(t,'Eligibility application submitted',now,input.vendor);
  } else if(action==='review'){
    require(s==='open','Qualification window closed.');
    const q=eligibility(t,input.vendor);
    require(q&&q.status==='pending','No pending application.');
    require(input.decision==='approved'||input.decision==='rejected','Invalid decision.');
    require(text(input.reason,500),'Provide a review reason.');
    q.status=input.decision;q.reason=input.reason;
    event(t,'Eligibility '+input.decision,now,input.vendor);
  } else if(action==='commit'){
    require(s==='open','Bidding has closed.');
    require(text(input.vendor)&&hex(input.commitment),'Invalid vendor or commitment.');
    require(!t.requirements||eligibility(t,input.vendor)?.status==='approved','Eligibility approval required.');
    require(!t.bids.some(b=>b.vendor===input.vendor),'Vendor already submitted.');
    t.bids.push({vendor:input.vendor,commitment:input.commitment,reveal:null,...(input.chainKey?{chainKey:input.chainKey,chainCommitment:input.chainCommitment,chainOrder:input.chainOrder}:{})});
    event(t,'Bid sealed',now,input.commitment);
  } else if(action==='reveal'){
    require(s==='reveal','Not in the reveal window.');
    const b=t.bids.find(b=>b.vendor===input.vendor);
    require(b&&!b.reveal,'No unrevealed bid found.');
    require(integer(input.amount,minimumBid(t),t.budget)&&hex(input.nonce),'Invalid opening.');
    require(commitment(t.id,b.vendor,input.amount,input.nonce)===b.commitment,'Opening does not match commitment.');
    b.reveal={amount:input.amount};
    event(t,'Bid opening verified',now,b.commitment);
  } else if(action==='finalize'){
    require(s==='evaluation'||(s==='reveal'&&t.bids.length>0&&t.bids.every(b=>b.reveal)),'Wait until all bids open or the reveal window ends.');
    const winner=t.bids.filter(b=>b.reveal).sort((a,b)=>a.reveal.amount-b.reveal.amount||(t.chain? a.chainOrder-b.chainOrder:a.commitment.localeCompare(b.commitment)))[0];
    t.finalized=true;
    if(winner){
      t.award={vendor:winner.vendor,amount:winner.reveal.amount,commitment:winner.commitment};
      let allocated=0;
      const plan=t.plan??defaultPlan;
      t.milestones=plan.map((m,index)=>{
        const amount=index===plan.length-1?t.award.amount-allocated:Math.floor(t.award.amount*m.percent/100);
        allocated+=amount;
        return {name:m.name,amount,approved:false,released:false};
      });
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
    event(t,action==='approve'?'Milestone approved':t.chain?'Cardano settlement confirmed':'Local settlement recorded',now,m.name);
  } else throw new Error('Unknown action.');
  return t;
}
export function publicView(t,now=Date.now(),actor=null){
  const canReview=actor?.role==='Authority';
  const qualifications=(t.qualifications??[]).filter(q=>canReview||q.vendor===actor?.username);
  const c=t.chain?.cardano;
  const cardano=c?{wallets:c.wallets,funding:c.funding,releases:c.releases,pending:c.pending?{kind:c.pending.kind,index:c.pending.index,hash:c.pending.hash,roles:c.pending.roles,signed:Object.keys(c.pending.signatures),submitted:!!c.pending.submitted,lovelace:c.pending.lovelace}:null}:undefined;
  const chain=t.chain?{...t.chain,cardano}:t.chain;
  return {...t,chain,qualifications,minimumBid:minimumBid(t),stage:stage(t,now),bids:t.bids.map(b=>({vendor:b.vendor,commitment:b.commitment,opened:!!b.reveal,...(b.chainKey?{chainKey:b.chainKey,chainCommitment:b.chainCommitment}:{})}))};
}
