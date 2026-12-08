import {createServer} from 'node:http';
import {readFileSync,writeFileSync,renameSync,mkdirSync,existsSync,statSync,createReadStream} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import {createTender,apply,publicView} from './domain.mjs';
import {createAuth} from './auth.mjs';
import {midnightConfig,readVerifiedMidnight,verifyMidnightOpening,chooseCandidate} from './midnight.mjs';
import {indexerConfigured,indexerHttp,installIndexerWs} from './indexer-proxy.mjs';
import {cardanoEnabled,issueChallenge,bindWallet,prepareFunding,prepareRelease,unsignedFor,recordWitness,submitPending,confirmPending} from './cardano.mjs';
let mutation=Promise.resolve();

const data=resolve(process.env.DATA_DIR||'data'),dist=resolve('dist');
mkdirSync(data,{recursive:true});
const auth=createAuth(data,process.env.COOKIE_SECURE==='1');
const file=resolve(data,'tenders.json');
let tenders=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):[];
function persist(next){
 writeFileSync(file+'.tmp',JSON.stringify(next),{mode:0o600});
 renameSync(file+'.tmp',file);tenders=next;
}
const json=(res,status,value)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(value));};
const redact=message=>[process.env.MIDNIGHT_BLOCKFROST_PROJECT_ID,process.env.CARDANO_BLOCKFROST_PROJECT_ID,process.env.CARDANO_KOIOS_TOKEN].filter(Boolean).reduce((s,secret)=>s.replaceAll(secret,'[redacted]').replaceAll(encodeURIComponent(secret),'[redacted]'),message);
const reject=(status,message)=>{throw Object.assign(new Error(message),{status});};
function permit(actor,role){if(actor.role!==role)reject(403,'You do not have permission for this action.');}
async function body(req){
 let result='';for await(const chunk of req){result+=chunk;if(result.length>65536)reject(413,'Request too large.');}
 const v=JSON.parse(result);
 if(!v||typeof v!=='object'||Array.isArray(v))reject(400,'Invalid request.');
 return v;
}
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.wasm':'application/wasm','.json':'application/json'};
const server=createServer(async(req,res)=>{
 let unlock;
 try{
  const path=new URL(req.url,'http://localhost').pathname;
  if(path==='/api/health'&&req.method==='GET')return json(res,200,{ok:true,mode:'local-prototype'});
  if(path.startsWith('/api/')){
   const actor=auth.current(req);
   if(path==='/api/midnight/indexer'&&req.method==='POST'){if(!actor)reject(401,'Sign in required.');if(req.headers.origin&&new URL(req.headers.origin).host!==req.headers.host)reject(403,'Origin rejected.');if(!indexerConfigured())reject(503,'Indexer not configured.');return await indexerHttp(req,res);}
   if(req.method==='POST'){
    if(req.headers.origin&&new URL(req.headers.origin).host!==req.headers.host)reject(403,'Origin rejected.');
    if(!req.headers['content-type']?.startsWith('application/json'))reject(415,'JSON required.');
    const input=await body(req);
    if(path==='/api/login')return json(res,200,auth.login(req,input,res));
    if(!actor)reject(401,'Sign in required.');
    if(path==='/api/logout'){auth.logout(req,res);return json(res,200,{ok:true});}
    if(path==='/api/password'){auth.changePassword(actor,input);auth.logout(req,res);return json(res,200,{ok:true});}
    if(path==='/api/accounts'){
     permit(actor,'Authority');
     if(input.role==='Authority')reject(403,'Only the initial authority account is supported.');
     return json(res,201,auth.add(input));
    }
    const previous=mutation;mutation=new Promise(resolve=>{unlock=resolve;});await previous;
    const next=structuredClone(tenders);
    const cardanoMatch=path.match(/^\/api\/tenders\/([a-f0-9-]+)\/cardano\/(challenge|bind|fund|release|unsigned|sign|submit|confirm)$/);
    if(cardanoMatch){
     if(!cardanoEnabled())reject(503,'Cardano Preprod is not enabled.');
     const t=next.find(t=>t.id===cardanoMatch[1]);if(!t?.chain?.state?.finalized||!t.award)reject(409,'A verified Midnight award is required.');
     const op=cardanoMatch[2];
     if(op==='challenge')return json(res,200,await issueChallenge(t,actor,input.address));
     if(op==='unsigned')return json(res,200,unsignedFor(t,actor));
     if(op==='bind')await bindWallet(t,actor,input.signature);
     if(op==='fund')await prepareFunding(t,actor,input.ada);
     if(op==='release')await prepareRelease(t,actor);
     if(op==='sign')await recordWitness(t,actor,input.witness);
     if(op==='submit')await submitPending(t,actor);
     if(op==='confirm')await confirmPending(t,actor);
     persist(next);return json(res,200,publicView(t,Date.now(),actor));
    }
    if(path==='/api/tenders'){
     permit(actor,'Authority');if(input.mode==='preprod'&&(!midnightConfig()||!cardanoEnabled()||!input.requirements?.trim()))reject(400,'Preprod requires configured Midnight services and eligibility criteria.');const t=createTender(input);next.unshift(t);persist(next);return json(res,201,publicView(t,Date.now(),actor));
    }
    const chainMatch=path.match(/^\/api\/tenders\/([a-f0-9-]+)\/(attach-midnight|sync-midnight|nominee)$/);
    if(chainMatch){
     const t=next.find(t=>t.id===chainMatch[1]);if(!t?.chain)reject(404,'Preprod tender not found.');
     const operation=chainMatch[2];
     if(operation==='attach-midnight'){
      permit(actor,'Authority');if(t.chain.address||t.bids.length||Date.now()>=t.deadline)reject(409,'Contract cannot be attached now.');
      if(tenders.some(x=>x.chain?.address===input.address))reject(409,'Contract already linked.');
      const state=await readVerifiedMidnight(t,input.address);if(Object.keys(state.commitments).length||Object.keys(state.registered).length||state.finalized)reject(409,'Attach a fresh contract.');
      t.chain={address:state.address,state};persist(next);return json(res,200,publicView(t,Date.now(),actor));
     }
     if(!t.chain.address)reject(409,'Deploy the contract first.');
     const state=await readVerifiedMidnight(t);
     if(operation==='nominee'){permit(actor,'Authority');if(Date.now()<t.deadline)reject(409,'Bidding is still open.');return json(res,200,chooseCandidate(t,state));}
     t.chain.state=state;persist(next);return json(res,200,publicView(t,Date.now(),actor));
    }
    const match=path.match(/^\/api\/tenders\/([a-f0-9-]+)\/(qualify|review|commit|reveal|finalize|evidence|approve|release)$/);
    if(match){
     const t=next.find(t=>t.id===match[1]);if(!t)reject(404,'Tender not found.');
     const action=match[2];
     if(['qualify','commit','reveal','evidence'].includes(action)){
      permit(actor,'Vendor');input.vendor=actor.username;
     }else permit(actor,action==='approve'?'Verifier':'Authority');
     if(t.chain){
      if(!t.chain.address)reject(409,'Deploy the Midnight contract first.');
      if(action==='qualify'){
       if(typeof input.chainKey!=='string'||!/^[0-9a-f]{64}$/.test(input.chainKey)||t.qualifications.some(q=>q.vendor!==actor.username&&q.chainKey===input.chainKey))reject(400,'A unique Midnight bidder key is required.');
      }else if(action==='review'&&input.decision==='approved'){
       const q=t.qualifications.find(q=>q.vendor===input.vendor);const state=await readVerifiedMidnight(t);
       if(!q?.chainKey||!state.registered[q.chainKey])reject(409,'Register this eligible bidder on Midnight first.');t.chain.state=state;
      }else if(action==='commit'){
       const q=t.qualifications.find(q=>q.vendor===actor.username);const state=await readVerifiedMidnight(t);
       if(!q?.chainKey||!state.commitments[q.chainKey])reject(409,'Submit your sealed bid on Midnight first.');
       input.chainKey=q.chainKey;input.chainCommitment=state.commitments[q.chainKey];input.chainOrder=state.registered[q.chainKey];t.chain.state=state;
      }else if(action==='reveal'){
       if(Date.now()<t.deadline)reject(409,'Bidding is still open.');
       const b=t.bids.find(b=>b.vendor===actor.username);if(!b?.chainCommitment||!await verifyMidnightOpening(input.amount,input.chainSalt,b.chainCommitment))reject(400,'Opening does not match the Midnight commitment.');
      }else if(action==='finalize'){
       const state=await readVerifiedMidnight(t),winner=chooseCandidate(t,state);
       if(!state.finalized||state.candidate!==winner.key||state.candidateAmount!==winner.amount)reject(409,'Finalize the verified Midnight award first.');t.chain.state=state;
      }else if(action==='approve'){
       if(!t.chain.cardano?.funding||t.chain.cardano.wallets.Verifier?.username!==actor.username)reject(403,'Only the assigned verifier may approve funded milestones.');
      }else if(action==='release')reject(409,'A verified Cardano escrow release is required for a Preprod tender.');
     }
     apply(t,action,input);persist(next);return json(res,200,publicView(t,Date.now(),actor));
    }
   }
   if(!actor)reject(401,'Sign in required.');
   if(req.method==='GET'&&path==='/api/cardano/config')return json(res,200,{enabled:cardanoEnabled()});
   if(req.method==='GET'&&path==='/api/midnight/config')return json(res,200,midnightConfig());
   if(req.method==='GET'&&path==='/api/session')return json(res,200,actor);
   if(req.method==='GET'&&path==='/api/accounts'){permit(actor,'Authority');return json(res,200,auth.list());}
   if(req.method==='GET'&&path==='/api/tenders')return json(res,200,tenders.map(t=>publicView(t,Date.now(),actor)));
   return json(res,404,{error:'Not found.'});
  }
  if(req.method!=='GET')return json(res,405,{error:'Method not allowed.'});
  const target=resolve(dist,'.'+decodeURIComponent(path==='/'?'/index.html':path));
  if(!target.startsWith(dist+sep)||!existsSync(target)||!statSync(target).isFile())return json(res,404,{error:'Run npm run build first, or check the URL.'});
  const connections='';
  res.writeHead(200,{'Content-Type':types[extname(target)]||'application/octet-stream','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'"+connections+"; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"});
  createReadStream(target).pipe(res);
 }catch(error){json(res,error.status||400,{error:error instanceof Error?redact(error.message):'Request failed.'});}finally{unlock?.();}
});
installIndexerWs(server,auth);
server.listen(Number(process.env.PORT||4173),process.env.HOST||'127.0.0.1',()=>console.log('ShieldBid listening on port '+server.address().port));
