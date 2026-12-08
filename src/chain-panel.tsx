import {useState,type FormEvent} from 'react';
import type {Tender} from './procurement';
import type {MidnightConfig,MidnightSession} from './midnight-client';
type Props={tender:Tender;role:string;username:string;config:MidnightConfig|null;session:MidnightSession|null;setSession:(s:MidnightSession|null)=>void;busy:boolean;act:(name:string,payload?:object)=>Promise<unknown>;run:(fn:()=>Promise<unknown>)=>Promise<void>;api:<T>(path:string,input?:object)=>Promise<T>};
export function ChainPanel({tender,role,username,config,session,setSession,busy,act,run,api}:Props){
 const [password,setPassword]=useState(''),[address,setAddress]=useState(''),[error,setError]=useState(''),[connecting,setConnecting]=useState(false);
 const chain=tender.chain;
 if(!chain)return null;
 const state=chain.state,own=tender.bids.find(b=>b.vendor===username),addressOnChain=chain.address;
 async function connect(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(!config)return;setConnecting(true);setError('');
  try{const {createMidnightSession}=await import('./midnight-client');setSession(await createMidnightSession(config,password,username));setPassword('');}
  catch(e){setError(e instanceof Error?e.message:'Could not connect to Midnight.');}
  finally{setConnecting(false);}
 }
 return <section className="subsection"><div className="form-footer"><h3>Midnight Preprod</h3><span className="category">{state?.finalized?'Award finalized':addressOnChain?'Contract linked':'Awaiting deployment'}</span></div>
 {!config&&<p className="muted">Preprod indexer and contract artifacts must be configured by the operator.</p>}
 {config&&!session&&role!=='Auditor'&&<form className="form inline-form" onSubmit={connect}><label>Private-state passphrase<input type="password" value={password} minLength={16} required onChange={e=>setPassword(e.target.value)} autoComplete="off"/></label><p className="muted">Use the same passphrase and wallet for this account each time. It encrypts the private contract state on your device.</p><button className="primary" disabled={connecting}>{connecting?'Connecting…':'Unlock Midnight workspace'}</button>{error&&<p className="error" role="alert">{error}</p>}</form>}
 {session&&<div className="form-footer"><small>Private-state session unlocked</small><button onClick={()=>setSession(null)}>Lock</button></div>}
 {!addressOnChain&&role==='Authority'&&session&&<div className="form inline-form"><button className="primary" disabled={busy||tender.stage!=='open'} onClick={()=>void run(async()=>{const deployed=await session.deploy(tender);setAddress(deployed);await act('attach-midnight',{address:deployed});})}>Deploy tender contract</button><label>Recover existing deployment<input value={address} onChange={e=>setAddress(e.target.value)} placeholder="64-character contract address"/></label><button disabled={busy||!address.trim()} onClick={()=>void run(async()=>{await act('attach-midnight',{address:address.trim()});})}>Verify and link contract</button></div>}
 {addressOnChain&&<><code className="digest">{addressOnChain}</code><div className="chain-counts"><div><small>Registered</small><strong>{Object.keys(state?.registered??{}).length}</strong></div><div><small>Commitments</small><strong>{Object.keys(state?.commitments??{}).length}</strong></div><div><small>Confirmations</small><strong>{state?.confirmed.length??0}</strong></div></div><button disabled={busy} onClick={()=>void run(async()=>{await act('sync-midnight');})}>Refresh verified chain state</button>
 {state?.nominated&&<p>Proposed award: {state.candidateAmount.toLocaleString('en-LK')} LKR</p>}
 {session&&role==='Authority'&&!state?.nominated&&['reveal','evaluation'].includes(tender.stage)&&<button className="primary chain-action" disabled={busy||!tender.bids.length||tender.bids.some(b=>!b.opened)} onClick={()=>void run(async()=>{const nominee=await api<{key:string;amount:number}>('tenders/'+tender.id+'/nominee',{});await session.nominate(addressOnChain,nominee.key,nominee.amount);await act('sync-midnight');})}>Nominate verified lowest bid</button>}
 {session&&role==='Vendor'&&state?.nominated&&!state.finalized&&own?.chainKey&&!state.confirmed.includes(own.chainKey)&&<button className="primary chain-action" disabled={busy} onClick={()=>void run(async()=>{const opening=await session.loadBid(addressOnChain);if(!opening)throw new Error('Original encrypted bid opening is unavailable.');await session.attest(addressOnChain,opening.amount);await act('sync-midnight');})}>Prove award comparison</button>}
 {session&&role==='Authority'&&state?.nominated&&(!state.finalized||!tender.award)&&<button className="primary chain-action" disabled={busy||state.confirmed.length!==Object.keys(state.commitments).length} onClick={()=>void run(async()=>{if(!state.finalized)await session.finalize(addressOnChain);await act('finalize');})}>Finalize on-chain award</button>}
 </>}
 <p className="muted">All committed bidders must confirm the proposed award. An absent or noncooperative bidder blocks finalization.</p></section>;
}
