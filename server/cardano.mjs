import {createHash,randomBytes,createPublicKey,verify} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {apply} from './domain.mjs';

const challenges=new Map();
const hex=(v,length)=>typeof v==='string'&&v.length===length&&/^[0-9a-f]+$/.test(v);
const ensure=(value,message)=>{if(!value)throw new Error(message);};
const sameRef=(a,b)=>a.txHash===b.txHash&&a.outputIndex===b.outputIndex;
const adaOnly=(u,quantity)=>u.output.amount.length===1&&u.output.amount[0].unit==='lovelace'&&(quantity===undefined||String(u.output.amount[0].quantity)===String(quantity));
const ready=()=>process.env.CARDANO_PREPROD==='1';
export const cardanoEnabled=ready;
let sdkPromise;
async function sdk(){return sdkPromise??=import('@meshsdk/core');}
async function provider(){ensure(ready(),'Cardano Preprod is not enabled.');const {KoiosProvider,BlockfrostProvider}=await sdk();const token=process.env.CARDANO_BLOCKFROST_PROJECT_ID?.trim();if(token&&!token.startsWith('preprod'))throw new Error('Use a Cardano Preprod project ID.');return token?new BlockfrostProvider(token):new KoiosProvider('preprod',process.env.CARDANO_KOIOS_TOKEN||undefined);}
function participants(t){
 const p=t.chain.cardano??={wallets:{},pending:null,funding:null,releases:[]};
 return p;
}
function roleFor(t,actor){
 ensure(t.chain?.state?.finalized&&t.award,'A verified Midnight award is required.');
 ensure(['Authority','Verifier','Vendor'].includes(actor.role),'This role cannot sign escrow transactions.');
 if(actor.role==='Vendor')ensure(t.award.vendor===actor.username,'Only the winning vendor can bind the recipient wallet.');
 return actor.role;
}
function awardDigest(t){
 return createHash('sha256').update(JSON.stringify(['shieldbid:award:v1',t.id,t.chain.address,t.chain.state.candidate,t.award.amount])).digest('hex');
}
export async function issueChallenge(t,actor,rawAddress){
 ensure(ready(),'Cardano Preprod is not enabled.');
 const role=roleFor(t,actor);
 ensure(typeof rawAddress==='string'&&/^[0-9a-f]{58,250}$/.test(rawAddress)&&rawAddress.length%2===0,'Invalid wallet address.');
 const {core,deserializeAddress}=await sdk();
 const address=core.Address.fromBytes(rawAddress).toBech32();
 ensure(address.startsWith('addr_test1'),'Only testnet payment addresses are accepted.');
 const {pubKeyHash}=deserializeAddress(address);
 ensure(hex(pubKeyHash,56),'A payment key address is required.');
 const nonce=randomBytes(32).toString('hex');
 const message='ShieldBid Preprod wallet binding\nTender: '+t.id+'\nAccount: '+actor.username+'\nRole: '+role+'\nAddress: '+address+'\nNonce: '+nonce;
 const key=t.id+':'+actor.username;
 challenges.set(key,{message,address,pubKeyHash,expires:Date.now()+300000});
 return {message};
}
export async function bindWallet(t,actor,signature){
 const role=roleFor(t,actor),p=participants(t),key=t.id+':'+actor.username;
 ensure(!p.pending&&!p.funding,'Wallets are immutable after escrow preparation.');
 const challenge=challenges.get(key);challenges.delete(key);
 ensure(challenge&&challenge.expires>Date.now(),'Request a fresh wallet challenge.');
 const {checkSignature,core}=await sdk();
 ensure(signature&&typeof signature.key==='string'&&typeof signature.signature==='string','Invalid wallet signature.');
 ensure(await checkSignature(challenge.message,signature,challenge.address),'Wallet ownership proof failed.');
 const publicKey=core.getPublicKeyFromCoseKey(signature.key);
 ensure(core.blake2b.hash(Buffer.from(publicKey).toString('hex'),28)===challenge.pubKeyHash,'Use the payment key, not the stake key.');
 ensure(!Object.entries(p.wallets).some(([r,w])=>r!==role&&w.pubKeyHash===challenge.pubKeyHash),'Authority, verifier and recipient must have distinct payment keys.');
 ensure(!p.wallets[role]||p.wallets[role].username===actor.username,'This role is already assigned.');
 p.wallets[role]={username:actor.username,address:challenge.address,pubKeyHash:challenge.pubKeyHash};
}
async function escrowData(t){
 const m=await sdk(),blueprint=JSON.parse(readFileSync('contracts/cardano/plutus.json','utf8'));
 const validator=blueprint.validators.find(v=>v.title.endsWith('.spend'));
 ensure(validator,'Missing milestone validator blueprint.');
 const code=validator.compiledCode,address=m.serializePlutusScript({code,version:'V3'},undefined,0).address;
 const p=participants(t);
 ensure(p.wallets.Authority&&p.wallets.Verifier&&p.wallets.Vendor,'Bind the authority, independent verifier and awarded vendor wallets first.');
 const datum=(index,lovelace)=>m.mConStr0([p.wallets.Authority.pubKeyHash,p.wallets.Verifier.pubKeyHash,p.wallets.Vendor.pubKeyHash,awardDigest(t),index,lovelace]);
 return {m,code,address,p,datum};
}
function signer(t,actor){
 const role=roleFor(t,actor),p=participants(t);
 ensure(p.wallets[role]?.username===actor.username,'Bind the correct wallet first.');
 return role;
}
export function milestoneAmounts(t,ada){
 ensure(Number.isSafeInteger(ada)&&ada>=3&&ada<=1000,'Enter 3–1000 total test ADA.');
 const total=ada*1000000;let allocated=0;
 const amounts=t.milestones.map((m,i)=>{const amount=i===t.milestones.length-1?total-allocated:Number(BigInt(total)*BigInt(m.amount)/BigInt(t.award.amount));allocated+=amount;return amount;});
 ensure(amounts.every(a=>a>=3000000),'Each milestone needs at least 3 test ADA. Increase the total escrow amount.');return amounts;
}
export async function prepareFunding(t,actor,ada){
 ensure(actor.role==='Authority'&&signer(t,actor)==='Authority','Authority signature required.');
 const {m,address,p,datum}=await escrowData(t);
 ensure(!p.pending&&!p.funding,'An escrow transaction already exists.');
 const amounts=milestoneAmounts(t,ada),lovelace=ada*1000000,network=await provider(),auth=p.wallets.Authority;
 const utxos=await network.fetchAddressUTxOs(auth.address);
 ensure(utxos.length,'No spendable Preprod funds at the bound authority address.');
 const tx=new m.MeshTxBuilder({fetcher:network,evaluator:network});
 for(let i=0;i<t.milestones.length;i++)tx.txOut(address,[{unit:'lovelace',quantity:String(amounts[i])}]).txOutInlineDatumValue(datum(i,amounts[i]));
 const unsigned=await tx.requiredSignerHash(auth.pubKeyHash).changeAddress(auth.address).selectUtxosFrom(utxos).complete();
 p.pending={kind:'fund',unsigned,hash:m.resolveTxHash(unsigned),roles:['Authority'],signatures:{},lovelace,amounts};
}
export async function prepareRelease(t,actor){
 ensure(actor.role==='Authority'&&signer(t,actor)==='Authority','Authority signature required.');
 const {m,code,address,p,datum}=await escrowData(t);
 ensure(p.funding&&!p.pending,'Fund escrow and clear any pending transaction first.');
 const index=t.milestones.findIndex(x=>!x.released);
 ensure(index>=0&&t.milestones[index].approved,'The current milestone must be approved.');
 const ref=p.funding.outputs[index],lovelace=p.funding.amounts[index],network=await provider();
 const utxos=await network.fetchAddressUTxOs(address),locked=utxos.find(u=>sameRef(u.input,ref));
 ensure(locked&&adaOnly(locked,lovelace)&&locked.output.plutusData,'Escrow output is missing or already spent.');
 ensure(m.core.deserializePlutusData(locked.output.plutusData).toCbor()===m.core.deserializePlutusData(m.serializeData(datum(index,lovelace))).toCbor(),'Escrow datum does not match the award.');
 const authority=p.wallets.Authority,verifier=p.wallets.Verifier,vendor=p.wallets.Vendor;
 const funds=await network.fetchAddressUTxOs(authority.address);
 const collateral=funds.find(u=>adaOnly(u)&&Number(u.output.amount[0].quantity)>=5000000);
 ensure(collateral,'A separate pure-ADA collateral UTxO of at least 5 ADA is required.');
 const fees=funds.filter(u=>!sameRef(u.input,collateral.input));
 ensure(fees.length,'A separate fee UTxO is required.');
 const tx=new m.MeshTxBuilder({fetcher:network,evaluator:network});
 const unsigned=await tx.spendingPlutusScriptV3().txIn(ref.txHash,ref.outputIndex,locked.output.amount,address).txInScript(code).txInInlineDatumPresent().txInRedeemerValue(m.mConStr0([])).txInCollateral(collateral.input.txHash,collateral.input.outputIndex,collateral.output.amount,authority.address).requiredSignerHash(authority.pubKeyHash).requiredSignerHash(verifier.pubKeyHash).txOut(vendor.address,[{unit:'lovelace',quantity:String(lovelace)}]).changeAddress(authority.address).selectUtxosFrom(fees).complete();
 p.pending={kind:'release',index,unsigned,hash:m.resolveTxHash(unsigned),roles:['Authority','Verifier'],signatures:{},lovelace};
}
export function unsignedFor(t,actor){
 const role=signer(t,actor),pending=participants(t).pending;
 ensure(pending?.roles.includes(role),'No transaction awaiting your signature.');
 return {unsigned:pending.unsigned,hash:pending.hash};
}
export async function recordWitness(t,actor,witness){
 const role=signer(t,actor),p=participants(t),pending=p.pending;
 ensure(pending?.roles.includes(role)&&!pending.submitted,'No signable transaction.');
 ensure(typeof witness==='string'&&witness.length<=32768&&/^[0-9a-f]+$/.test(witness)&&witness.length%2===0,'Invalid witness set.');
 const {core}=await sdk();
 const vkeys=core.TransactionWitnessSet.fromCbor(witness).vkeys()?.values()??[];
 const valid=vkeys.some(v=>{
  const [key,signature]=v.toCore();
  if(core.blake2b.hash(key,28)!==p.wallets[role].pubKeyHash)return false;
  const publicKey=createPublicKey({key:Buffer.concat([Buffer.from('302a300506032b6570032100','hex'),Buffer.from(key,'hex')]),format:'der',type:'spki'});
  return verify(null,Buffer.from(pending.hash,'hex'),publicKey,Buffer.from(signature,'hex'));
 });
 ensure(valid,'Witness does not sign this transaction with the bound payment key.');
 pending.signatures[role]=witness;
}
export async function submitPending(t,actor){
 ensure(actor.role==='Authority'&&signer(t,actor)==='Authority','Only the authority can submit.');
 const pending=participants(t).pending;
 ensure(pending&&pending.roles.every(r=>pending.signatures[r]),'Collect all required signatures first.');
 if(pending.submitted)return;
 const {core,resolveTxHash}=await sdk(),network=await provider();
 let signed=pending.unsigned;
 for(const role of pending.roles)signed=core.addVKeyWitnessSetToTransaction(signed,pending.signatures[role]);
 ensure(resolveTxHash(signed)===pending.hash,'Transaction body changed during signing.');
 const submitted=await network.submitTx(signed);
 ensure(submitted===pending.hash,'Unexpected submitted transaction hash.');
 pending.submitted=true;
}
export async function confirmPending(t,actor){
 ensure(actor.role==='Authority','Only the authority can record escrow confirmation.');
 const {m,address,p,datum}=await escrowData(t),pending=p.pending;
 ensure(pending&&pending.roles.every(r=>pending.signatures[r]),'No fully signed transaction to verify.');
 const network=await provider(),info=await network.fetchTxInfo(pending.hash);
 ensure(info?.hash===pending.hash&&info.block,'Transaction is not yet indexed in a block.');
 const outputs=await network.fetchUTxOs(pending.hash);
 if(pending.kind==='fund'){
  const refs=[];
  for(let index=0;index<t.milestones.length;index++){
   const expected=m.core.deserializePlutusData(m.serializeData(datum(index,pending.amounts[index]))).toCbor();
   const matching=outputs.filter(u=>u.output.address===address&&adaOnly(u,pending.amounts[index])&&u.output.plutusData&&m.core.deserializePlutusData(u.output.plutusData).toCbor()===expected);
   ensure(matching.length===1,'Confirmed transaction does not fund every exact milestone datum.');
   refs.push({txHash:pending.hash,outputIndex:matching[0].input.outputIndex});
  }
  p.funding={hash:pending.hash,lovelace:pending.lovelace,amounts:pending.amounts,outputs:refs};
 }else{
  ensure(outputs.some(u=>u.output.address===p.wallets.Vendor.address&&Number(u.output.amount.find(a=>a.unit==='lovelace')?.quantity)>=pending.lovelace),'Confirmed payout does not match the awarded recipient.');
  apply(t,'release',{index:pending.index});
  p.releases.push({index:pending.index,hash:pending.hash,lovelace:pending.lovelace});
 }
 p.pending=null;
}
export function publicCardano(p){
 if(!p)return undefined;
 const pending=p.pending?{kind:p.pending.kind,index:p.pending.index,hash:p.pending.hash,roles:p.pending.roles,signed:Object.keys(p.pending.signatures),submitted:!!p.pending.submitted,lovelace:p.pending.lovelace}:null;
 return {wallets:p.wallets,funding:p.funding,releases:p.releases,pending};
}
