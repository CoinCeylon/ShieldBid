import {useEffect,useState,type FormEvent} from 'react';
import {createRoot} from 'react-dom/client';
import {Status,StatusIndicator,StatusLabel} from './status';
import './style.css';

type Stage='open'|'reveal'|'evaluation'|'awarded'|'completed'|'closed';
type Bid={vendor:string;commitment:string;opened:boolean};
type Milestone={name:string;amount:number;approved:boolean;released:boolean};
type Tender={id:string;title:string;budget:number;deadline:number;revealUntil:number;stage:Stage;bids:Bid[];award:{vendor:string;amount:number;commitment:string}|null;milestones:Milestone[];audit:{at:number;action:string;detail:string;hash:string}[]};
type Opening={vendor:string;amount:number;nonce:string};
type Role='Authority'|'Vendor'|'Verifier';
const currency=(n:number)=>'LKR '+n.toLocaleString('en-LK');
const labels:Record<Stage,string>={open:'Bidding open',reveal:'Reveal window',evaluation:'Ready to evaluate',awarded:'Awarded',completed:'Completed',closed:'No valid bids'};
const hex=(a:ArrayBuffer|Uint8Array)=>Array.from(a instanceof Uint8Array?a:new Uint8Array(a),b=>b.toString(16).padStart(2,'0')).join('');
const date=(n:number)=>new Date(n).toLocaleString();
async function api<T>(path:string,input?:object):Promise<T>{
 const response=await fetch('/api/'+path,input?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)}:undefined);
 const data=await response.json();
 if(!response.ok)throw new Error(data.error||'Request failed.');
 return data as T;
}
function App(){
 const [items,setItems]=useState<Tender[]>([]),[selected,setSelected]=useState(''),[role,setRole]=useState<Role>('Authority');
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[failure,setFailure]=useState(''),[create,setCreate]=useState(false);
 const [vendor,setVendor]=useState(''),[amount,setAmount]=useState(''),[opening,setOpening]=useState<Opening|null>(null);
 const [clock,setClock]=useState(Date.now());
 const tender=items.find(t=>t.id===selected)??items[0];
 useEffect(()=>{
  let active=true;
  const refresh=()=>api<Tender[]>('tenders').then(data=>{if(active){setItems(data);setClock(Date.now());}}).catch(e=>{if(active)setFailure(String(e.message));});
  void refresh();const timer=setInterval(refresh,2000);return()=>{active=false;clearInterval(timer);};
 },[]);
 useEffect(()=>{
  try{setOpening(tender&&vendor?JSON.parse(localStorage.getItem('shieldbid:'+tender.id+':'+vendor.trim())||'null'):null);}
  catch{setOpening(null);}
 },[tender?.id,vendor]);
 async function run(fn:()=>Promise<void>){
  setBusy(true);setFailure('');setNotice('');
  try{await fn();setItems(await api<Tender[]>('tenders'));setClock(Date.now());}catch(e){setFailure(e instanceof Error?e.message:'Request failed.');}finally{setBusy(false);}
 }
 async function action(name:string,payload:object={}){
  if(!tender)return;
  await api('tenders/'+tender.id+'/'+name,payload);
 }
 function publish(e:FormEvent<HTMLFormElement>){
  e.preventDefault();const f=new FormData(e.currentTarget);
  void run(async()=>{
   const t=await api<Tender>('tenders',{title:String(f.get('title')).trim(),budget:Number(f.get('budget')),bidSeconds:Number(f.get('bidSeconds')),revealSeconds:Number(f.get('revealSeconds'))});
   setSelected(t.id);setCreate(false);setNotice('Tender published.');
  });
 }
 function seal(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(!tender)return;
  void run(async()=>{
   const name=vendor.trim(),saved=opening,price=saved?.amount??Number(amount),nonce=saved?.nonce??hex(crypto.getRandomValues(new Uint8Array(32)));
   if(!Number.isSafeInteger(price)||price<1||price>tender.budget)throw new Error('Enter a whole LKR bid within the budget.');
   const key='shieldbid:'+tender.id+':'+name;
   if(tender.bids.some(b=>b.vendor===name))throw new Error('An opening already exists for this vendor.');
   const secret={vendor:name,amount:price,nonce};
   const digest=hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([tender.id,name,price,nonce]))));
   localStorage.setItem(key,JSON.stringify(secret));setOpening(secret);
   await action('commit',{vendor:name,commitment:digest});setNotice('Bid sealed. Keep this browser profile for the reveal.');
  });
 }
 const elapsed=tender?Math.max(0,Math.ceil(((tender.stage==='open'?tender.deadline:tender.revealUntil)-clock)/1000)):0;
 const released=tender?.milestones.filter(m=>m.released).reduce((sum,m)=>sum+m.amount,0)??0;
 const next=tender?.milestones.findIndex(m=>!m.released)??-1;
 return <div className="shell">
  <aside><a className="brand" href="/"><span className="mark">S</span><span>ShieldBid<small>PROCUREMENT</small></span></a>
   <div className="nav-label">WORKSPACE</div>
   <nav>{(['Authority','Vendor','Verifier'] as Role[]).map(r=><button key={r} className={role===r?'active':''} onClick={()=>{setRole(r);setCreate(false);setNotice('');}}><span>{r==='Authority'?'▦':r==='Vendor'?'◇':'✓'}</span>{r}</button>)}</nav>
   <div className="side-bottom"><Status status="online"><StatusIndicator/><StatusLabel>Local prototype</StatusLabel></Status><small>Midnight and Cardano<br/>Not connected</small></div>
  </aside>
  <main><header><span>Workspace / {role}</span><span className="environment">DEVELOPMENT MODE</span></header>
   <section className="heading"><div><p className="eyebrow">PROCUREMENT OPERATIONS</p><h1>{role==='Authority'?'Tender management':role==='Vendor'?'Supplier workspace':'Milestone verification'}</h1><p>Confidential submissions. Accountable decisions.</p></div>{role==='Authority'&&<button className="primary" onClick={()=>setCreate(!create)}>{create?'Cancel':'+ New tender'}</button>}</section>
   <div className="warning">Local demonstration only · role switching is not authentication · payments are simulated.</div>
   {failure&&<p role="alert" className="error">{failure}</p>}{notice&&<p role="status" className="success">{notice}</p>}
   {create&&<form className="panel form" onSubmit={publish}><h2>Publish tender</h2><label>Project name<input name="title" required maxLength={120} placeholder="Commercial building renovation"/></label><div className="fields"><label>Budget (LKR)<input name="budget" type="number" min="1" max="1000000000" defaultValue="5000000" required/></label><label>Bidding window (seconds)<input name="bidSeconds" type="number" min="10" max="604800" defaultValue="60" required/></label><label>Reveal window (seconds)<input name="revealSeconds" type="number" min="10" max="604800" defaultValue="120" required/></label></div><button className="primary" disabled={busy}>Publish tender</button></form>}
   <div className="metrics"><div><small>Published tenders</small><strong>{items.length}</strong></div><div><small>Active bidding</small><strong>{items.filter(t=>t.stage==='open').length}</strong></div><div><small>Sealed submissions</small><strong>{items.reduce((n,t)=>n+t.bids.length,0)}</strong></div><div><small>Awarded contracts</small><strong>{items.filter(t=>t.award).length}</strong></div></div>
   <div className="workspace"><section className="panel list"><div className="panel-head"><h2>Tenders</h2><small>{items.length} records</small></div>{!items.length?<p className="empty">No tenders yet. Publish one to start.</p>:items.map(t=><button key={t.id} className={'tender '+(tender?.id===t.id?'chosen':'')} onClick={()=>{setSelected(t.id);setNotice('');}}><span className="ref">SB / {t.id.slice(0,8).toUpperCase()}</span><strong>{t.title}</strong><span>{currency(t.budget)}</span><Status status={t.stage==='open'?'online':t.stage==='reveal'?'degraded':'maintenance'}><StatusIndicator/><StatusLabel>{labels[t.stage]}</StatusLabel></Status></button>)}</section>
   {tender?<section className="panel detail"><div className="panel-head"><div><p className="ref">SB / {tender.id.slice(0,8).toUpperCase()}</p><h2>{tender.title}</h2></div><Status status={tender.stage==='open'?'online':tender.stage==='reveal'?'degraded':'maintenance'}><StatusIndicator/><StatusLabel>{labels[tender.stage]}</StatusLabel></Status></div>
   <div className="fields facts"><div><small>Budget</small><strong>{currency(tender.budget)}</strong></div><div><small>Bid deadline</small><strong>{date(tender.deadline)}</strong></div><div><small>Time remaining</small><strong>{['open','reveal'].includes(tender.stage)?elapsed+'s':'—'}</strong></div></div>
   <div className="subsection"><h3>Sealed submissions <span>{tender.bids.length}</span></h3>{tender.bids.length?<div className="table-scroll"><table><thead><tr><th>Vendor</th><th>Commitment</th><th>Opening</th></tr></thead><tbody>{tender.bids.map(b=><tr key={b.vendor}><td>{b.vendor}</td><td><code title={b.commitment}>{b.commitment.slice(0,12)}…</code></td><td>{b.opened?'Verified':'Sealed'}</td></tr>)}</tbody></table></div>:<p className="muted">No submissions received.</p>}</div>
   {role==='Vendor'&&['open','reveal'].includes(tender.stage)&&<form className="subsection form" onSubmit={seal}><h3>{tender.stage==='open'?'Submit sealed bid':'Reveal bid'}</h3><label>Demo vendor name<input value={vendor} required onChange={e=>setVendor(e.target.value)} placeholder="Vendor A"/></label>{tender.stage==='open'?<><label>Bid amount (LKR)<input type="number" value={amount} min="1" max={tender.budget} onChange={e=>setAmount(e.target.value)} required/></label><button className="primary" disabled={busy||tender.bids.some(b=>b.vendor===vendor.trim())}>{opening?'Retry sealed bid':'Seal bid'}</button>{opening&&<small>Opening saved in this browser. It will be needed after the deadline.</small>}</>:<button type="button" className="primary" disabled={!opening||busy} onClick={()=>void run(async()=>{if(opening){await action('reveal',opening);setNotice('Opening verified.');}})}>Reveal saved opening</button>}</form>}
   {role==='Authority'&&['reveal','evaluation'].includes(tender.stage)&&<div className="subsection"><button className="primary" disabled={busy||(tender.stage==='reveal'&&(!tender.bids.length||tender.bids.some(b=>!b.opened)))} onClick={()=>void run(async()=>{await action('finalize');setNotice('Evaluation finalized.');})}>Finalize evaluation</button><p className="muted">Lowest valid bid wins. Unrevealed bids are excluded after the reveal deadline.</p></div>}
   {tender.award&&<div className="subsection"><p className="eyebrow">VERIFIED OPENING · LOCAL AWARD</p><h3>{tender.award.vendor} — {currency(tender.award.amount)}</h3><div className="progress"><div style={{width:(released/tender.award.amount*100)+'%'}}/></div><p className="muted">{currency(released)} recorded / {currency(tender.award.amount)} awarded</p>{tender.milestones.map((m,i)=><div className="milestone" key={m.name}><div><strong>{m.name}</strong><small>{currency(m.amount)} · {m.released?'Recorded':m.approved?'Approved':'Pending'}</small></div>{i===next&&role==='Verifier'&&!m.approved&&<button disabled={busy} onClick={()=>void run(()=>action('approve',{index:i}))}>Approve</button>}{i===next&&role==='Authority'&&m.approved&&<button disabled={busy} onClick={()=>void run(()=>action('release',{index:i}))}>Record release</button>}</div>)}</div>}
   <div className="subsection"><h3>Local audit trail</h3>{[...tender.audit].reverse().map(a=><div key={a.hash} className="event"><span className="dot"/><div><strong>{a.action}</strong><small>{date(a.at)} · <code title={a.hash}>{a.hash.slice(0,12)}</code></small></div></div>)}</div>
   </section>:<section className="panel empty detail"><h2>Start with a tender</h2><p>Publish evaluation rules and accept sealed commitments.</p></section>}</div>
  </main>
 </div>;
}
createRoot(document.getElementById('root')!).render(<App/>);
