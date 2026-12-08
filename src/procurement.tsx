import {useState,type FormEvent} from 'react';

export type Stage='open'|'reveal'|'evaluation'|'awarded'|'completed'|'closed';
export type PlanItem={name:string;percent:number};
export type Qualification={vendor:string;registration:string;statement:string;digest:string;chainKey?:string;status:'pending'|'approved'|'rejected';reason?:string};
export type ChainState={address:string;issuer:string;registered:Record<string,number>;commitments:Record<string,string>;confirmed:string[];nominated:boolean;candidate:string;candidateAmount:number;finalized:boolean};
type CardanoState={wallets:Record<string,{username:string;address:string;pubKeyHash:string}>;funding:{hash:string;lovelace:number}|null;releases:{index:number;hash:string;lovelace:number}[];pending:{kind:'fund'|'release';index?:number;hash:string;roles:string[];signed:string[];submitted:boolean;lovelace:number}|null};
export type Tender={
 chain?:{address:string|null;state:ChainState|null;cardano?:CardanoState}|null;
 id:string;title:string;budget:number;deadline:number;revealUntil:number;stage:Stage;
 description?:string;requirements?:string;category?:string;plan?:PlanItem[];minimumBid?:number;qualifications:Qualification[];
 bids:{vendor:string;commitment:string;opened:boolean;chainKey?:string;chainCommitment?:string}[];
 award:{vendor:string;amount:number;commitment:string}|null;
 milestones:{name:string;amount:number;approved:boolean;released:boolean;evidence?:{description:string;digest:string}}[];
 audit:{at:number;action:string;detail:string;hash:string}[];
};
export const initialPlan:PlanItem[]=[{name:'Mobilization',percent:20},{name:'Delivery',percent:50},{name:'Handover',percent:30}];
export const labels:Record<Stage,string>={open:'Bidding open',reveal:'Reveal window',evaluation:'Ready to evaluate',awarded:'Awarded',completed:'Completed',closed:'No valid bids'};
export const currency=(n:number)=>'LKR '+n.toLocaleString('en-LK');
export const hex=(a:ArrayBuffer|Uint8Array)=>Array.from(a instanceof Uint8Array?a:new Uint8Array(a),b=>b.toString(16).padStart(2,'0')).join('');
export const date=(n:number)=>new Date(n).toLocaleString();

export function TenderForm({busy,onPublish,chainAvailable}:{busy:boolean;onPublish:(input:object)=>Promise<void>;chainAvailable:boolean}){
 const [plan,setPlan]=useState<PlanItem[]>(initialPlan),[timing,setTiming]=useState('standard');
 const total=plan.reduce((sum,m)=>sum+m.percent,0);
 function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();const f=new FormData(e.currentTarget);
  const unit=timing==='demo'?1:3600;
  void onPublish({title:String(f.get('title')).trim(),description:String(f.get('description')).trim(),requirements:String(f.get('requirements')).trim(),category:f.get('category'),mode:f.get('mode')??'local',budget:Number(f.get('budget')),bidSeconds:Number(f.get('bidWindow'))*unit,revealSeconds:Number(f.get('revealWindow'))*unit,plan:plan.map(m=>({...m,name:m.name.trim()}))});
 }
 return <form className="panel form publish-form" onSubmit={submit}>
  <div><h2>Publish a tender</h2><p className="muted">Set the scope, eligibility and payment schedule before accepting sealed bids.</p></div>
  <div className="fields two"><label>Project title<input name="title" required maxLength={120} placeholder="Commercial office construction"/></label><label>Category<select name="category"><option>Construction</option><option>IT & software</option><option>Goods & supplies</option><option>Professional services</option><option>General</option></select></label></div>
  <label>Scope of work<textarea name="description" rows={4} required maxLength={2000} placeholder="Deliverables, location and project expectations"/></label>
  <label>Eligibility requirements<textarea name="requirements" rows={3} required maxLength={1500} placeholder="Business registration, relevant licences, qualifications and experience"/></label>
  <label>Settlement network<select name="mode"><option value="local">Local walkthrough</option>{chainAvailable&&<option value="preprod">Midnight + Cardano Preprod</option>}</select></label><label>Maximum budget (LKR)<input name="budget" type="number" min="1" max="1000000000" defaultValue="5000000" required/></label>
  <fieldset><legend>Submission schedule</legend><label>Timing<select value={timing} onChange={e=>setTiming(e.target.value)}><option value="standard">Standard (hours)</option><option value="demo">Quick walkthrough (seconds)</option></select></label>
   <div className="fields two" key={timing}><label>Bidding window ({timing==='demo'?'seconds':'hours'})<input name="bidWindow" type="number" min={timing==='demo'?10:1} max={timing==='demo'?604800:168} defaultValue={timing==='demo'?120:72} required/></label><label>Reveal window ({timing==='demo'?'seconds':'hours'})<input name="revealWindow" type="number" min={timing==='demo'?10:1} max={timing==='demo'?604800:168} defaultValue={timing==='demo'?120:24} required/></label></div></fieldset>
  <fieldset><legend>Contract milestones</legend><p className="muted">Percentages apply to the final awarded price, not the maximum budget.</p>
   {plan.map((m,i)=><div className="plan-row" key={i}><label>Milestone {i+1}<input value={m.name} maxLength={80} required onChange={e=>setPlan(old=>old.map((v,j)=>i===j?{...v,name:e.target.value}:v))}/></label><label>Share (%)<input type="number" value={m.percent} min={1} max={100} required onChange={e=>setPlan(old=>old.map((v,j)=>i===j?{...v,percent:Number(e.target.value)}:v))}/></label><button type="button" aria-label={'Remove milestone '+(i+1)} disabled={plan.length===1} onClick={()=>setPlan(old=>old.filter((_,j)=>i!==j))}>Remove</button></div>)}
   <div className="form-footer"><button type="button" disabled={plan.length>=8} onClick={()=>setPlan(old=>[...old,{name:'',percent:1}])}>+ Add milestone</button><strong className={total===100?'':'invalid'}>Allocated: {total}%</strong></div></fieldset>
  <p className="muted">Evaluation: lowest qualified, validly revealed bid. Unrevealed bids are excluded after the reveal deadline.</p>
  <button className="primary" disabled={busy||total!==100}>Publish tender</button>
 </form>;
}
export function TenderBrief({tender}:{tender:Tender}){
 return <div className="subsection brief"><h3>Project overview</h3><p className="category">{tender.category??'General'}</p><p className="preserve">{tender.description||'No project description was supplied for this tender.'}</p><h3>Eligibility criteria</h3><p className="preserve">{tender.requirements||'No additional qualification requirements.'}</p><h3>Payment schedule</h3><div className="plan-summary">{(tender.plan??initialPlan).map(m=><div key={m.name}><span>{m.name}</span><strong>{m.percent}%</strong></div>)}</div><p className="muted">Reveal closes {date(tender.revealUntil)}.</p></div>;
}
export function EligibilityPanel({tender,role,vendor,busy,act}:{tender:Tender;role:string;vendor:string;busy:boolean;act:(name:string,payload:object)=>Promise<void>}){
 const [file,setFile]=useState<File|null>(null),[error,setError]=useState(''),[reviewReasons,setReviewReasons]=useState<Record<string,string>>({});
 const own=tender.qualifications.find(q=>q.vendor===vendor);
 if(!tender.requirements||!['Authority','Vendor'].includes(role))return null;
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();setError('');const f=new FormData(e.currentTarget);
  try{if(!file||file.size>20*1024*1024)throw new Error('Choose a document of up to 20 MB.');
   await act('qualify',{registration:String(f.get('registration')).trim(),statement:String(f.get('statement')).trim(),digest:hex(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()))});
  }catch(err){setError(err instanceof Error?err.message:'Unable to register evidence.');}
 }
 return <section className="subsection"><h3>{role==='Authority'?'Vendor qualification review':'Your eligibility'}</h3>
 {role==='Authority'?(!tender.qualifications.length?<p className="muted">No applications yet.</p>:tender.qualifications.map(q=><article className="qualification" key={q.vendor}><div className="form-footer"><strong>{q.vendor}</strong><span className="category">{q.status}</span></div><p>Registration: {q.registration}</p><p className="preserve">{q.statement}</p><code className="digest">{q.digest}</code>{q.reason&&<p>Review note: {q.reason}</p>}{q.status==='pending'&&tender.stage==='open'&&<div className="form review-form"><label>Review note<input value={reviewReasons[q.vendor]??''} onChange={e=>setReviewReasons(old=>({...old,[q.vendor]:e.target.value}))} maxLength={500} placeholder="Reason for your decision"/></label><div className="form-footer"><button disabled={busy||!reviewReasons[q.vendor]?.trim()} onClick={()=>void act('review',{vendor:q.vendor,decision:'rejected',reason:reviewReasons[q.vendor].trim()})}>Reject</button><button className="primary" disabled={busy||!reviewReasons[q.vendor]?.trim()} onClick={()=>void act('review',{vendor:q.vendor,decision:'approved',reason:reviewReasons[q.vendor].trim()})}>Approve eligibility</button></div></div>}</article>)):<>
 {own&&<p className="qualification-state"><strong>{own.status==='approved'?'Approved to bid':own.status==='pending'?'Awaiting review':'Application rejected'}</strong>{own.reason&&<span>{own.reason}</span>}</p>}
 {(!own||own.status==='rejected')&&tender.stage==='open'&&<form className="form inline-form" onSubmit={submit}><label>Business registration number<input name="registration" required maxLength={120}/></label><label>How you meet the requirements<textarea name="statement" rows={3} required maxLength={500}/></label><label>Qualification evidence<input type="file" required onChange={e=>setFile(e.target.files?.[0]??null)}/></label><p className="muted">The file stays with you. Its fingerprint is registered; provide the document privately to the authority for review.</p>{error&&<p role="alert" className="error">{error}</p>}<button className="primary" disabled={busy}>Submit qualification</button></form>}
 </>}</section>;
}
export function EvidenceCheck({digest}:{digest:string}){
 const [result,setResult]=useState('');
 return <label className="evidence-check">Compare evidence file<input type="file" onChange={e=>{const file=e.target.files?.[0];if(!file)return;if(file.size>20*1024*1024){setResult('File exceeds 20 MB.');return;}void file.arrayBuffer().then(b=>crypto.subtle.digest('SHA-256',b)).then(b=>setResult(hex(b)===digest?'Fingerprint matches.':'Fingerprint does not match.')).catch(()=>setResult('Could not read the file.'));}}/><small role="status">{result}</small></label>;
}
