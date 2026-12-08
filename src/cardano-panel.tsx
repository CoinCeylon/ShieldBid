import {useState} from 'react';
import {cardanoSigningApi} from './wallets';
import type {Tender} from './procurement';
type Props={tender:Tender;role:string;username:string;enabled:boolean;busy:boolean;run:(fn:()=>Promise<unknown>)=>Promise<void>;api:<T>(path:string,input?:object)=>Promise<T>};
export function CardanoPanel({tender,role,username,enabled,busy,run,api}:Props){
 const [ada,setAda]=useState('30');
 if(!tender.chain||!tender.award)return null;
 const state=tender.chain.cardano,pending=state?.pending,allowed=role==='Authority'||role==='Verifier'||(role==='Vendor'&&tender.award.vendor===username);
 const bound=state?.wallets[role]?.username===username;
 const call=<T,>(action:string,payload:object={})=>api<T>('tenders/'+tender.id+'/cardano/'+action,payload);
 const allBound=['Authority','Verifier','Vendor'].every(r=>!!state?.wallets[r]);
 const next=tender.milestones.findIndex(m=>!m.released);
 const wallet=()=>cardanoSigningApi((window as Window&{cardano?:unknown}).cardano);
 return <section className="subsection"><div className="form-footer"><h3>Cardano Preprod escrow</h3><span className="category">{state?.funding?'Funded':pending?'Transaction pending':'Not funded'}</span></div>
 <p className="muted">Test ADA only. The LKR contract value is separate from testnet escrow amounts.</p>
 {!enabled&&<p className="muted">The operator must enable Cardano Preprod.</p>}
 <div className="plan-summary">{['Authority','Verifier','Vendor'].map(r=><div key={r}><span>{r==='Vendor'?'Awarded vendor':r}</span><strong>{state?.wallets[r]?.username??'Not bound'}</strong></div>)}</div>
 {enabled&&allowed&&!bound&&!state?.funding&&!pending&&<button disabled={busy} onClick={()=>void run(async()=>{const w=await wallet();const c=await call<{message:string}>('challenge',{address:w.address});const signature=await w.signData(c.message);await call('bind',{signature});})}>Bind and verify wallet</button>}
 {enabled&&role==='Authority'&&bound&&allBound&&!state?.funding&&!pending&&<div className="form inline-form"><label>Total test ADA<input type="number" min={3} max={1000} value={ada} onChange={e=>setAda(e.target.value)}/></label><button className="primary" disabled={busy} onClick={()=>void run(()=>call('fund',{ada:Number(ada)}))}>Prepare escrow funding</button></div>}
 {state?.funding&&<p>Funded: {state.funding.lovelace/1000000} test ADA. Funding transaction: <code className="digest">{state.funding.hash}</code></p>}
 {state?.releases.map(r=><p key={r.index}>Milestone {r.index+1} confirmed: <code className="digest">{r.hash}</code></p>)}
 {enabled&&role==='Authority'&&bound&&state?.funding&&!pending&&next>=0&&tender.milestones[next].approved&&<button className="primary" disabled={busy} onClick={()=>void run(()=>call('release'))}>Prepare milestone payment</button>}
 {pending&&<div className="qualification"><h4>{pending.kind==='fund'?'Fund escrow':'Release milestone '+((pending.index??0)+1)}</h4><code className="digest">{pending.hash}</code><p>Signatures: {pending.signed.length} / {pending.roles.length}</p>
 {allowed&&bound&&pending.roles.includes(role)&&!pending.signed.includes(role)&&!pending.submitted&&<button className="primary" disabled={busy} onClick={()=>void run(async()=>{const w=await wallet();const tx=await call<{unsigned:string;hash:string}>('unsigned');if(tx.hash!==pending.hash)throw new Error('Transaction changed; refresh before signing.');await call('sign',{witness:await w.signTx(tx.unsigned)});})}>Review and sign with wallet</button>}
 {role==='Authority'&&bound&&pending.roles.every(r=>pending.signed.includes(r))&&<div className="form-footer">{!pending.submitted&&<button className="primary" disabled={busy} onClick={()=>void run(()=>call('submit'))}>Submit signed transaction</button>}<button disabled={busy} onClick={()=>void run(()=>call('confirm'))}>Check chain confirmation</button></div>}
 </div>}</section>;
}
