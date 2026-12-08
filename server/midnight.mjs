import {createHash} from 'node:crypto';
import {existsSync,readFileSync} from 'node:fs';
import {resolve} from 'node:path';

const runtime=resolve('contracts/midnight/runtime');
const keys=['register','placeBid','nominate','attest','finalize'];
const hex=v=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v);
const tag=t=>createHash('sha256').update('shieldbid:tender:'+t.id).digest('hex');
const asHex=bytes=>Buffer.from(bytes).toString('hex');

export function midnightConfig(){
 const queryURL=process.env.MIDNIGHT_INDEXER_URL;
 const subscriptionURL=process.env.MIDNIGHT_INDEXER_WS;
 const artifacts=resolve('dist/midnight/compiler/contract-manifest.json');
 if(!queryURL||!subscriptionURL||!existsSync(artifacts))return null;
 const http=new URL(queryURL),ws=new URL(subscriptionURL);
 if(http.protocol!=='https:'||ws.protocol!=='wss:'||http.username||http.password||ws.username||ws.password)throw new Error('Configure trusted public HTTPS/WSS Midnight Preprod indexer endpoints.');
 return {queryURL,subscriptionURL,manifestHash:createHash('sha256').update(readFileSync(artifacts)).digest('hex')};
}
export async function readVerifiedMidnight(t,address=t.chain?.address){
 if(!hex(address))throw new Error('Invalid Midnight contract address.');
 const config=midnightConfig();
 if(!config)throw new Error('Midnight Preprod indexer and compiled artifacts are not configured.');
 const [{indexerPublicDataProvider},{verifyContractState},{ContractState},{ledger}]=await Promise.all([
  import('@midnightntwrk/midnight-js-indexer-public-data-provider'),
  import('@midnightntwrk/midnight-js-contracts'),
  import('@midnight-ntwrk/compact-runtime'),
  import('../contracts/midnight/runtime/index.js')
 ]);
 const provider=indexerPublicDataProvider({queryURL:config.queryURL,subscriptionURL:config.subscriptionURL});
 const read=await provider.queryContractState(address);
 if(!read||read.contractState.era!=='v9')throw new Error('No matching Ledger 9 contract on the configured network.');
 await verifyContractState(keys.map(k=>[k,new Uint8Array(readFileSync(resolve(runtime,'keys',k+'.verifier')))]),read.contractState,address);
 const state=ledger(read.contractState.deserialize({v9:ContractState}).data);
 if(asHex(state.tenderTag)!==tag(t)||state.budget!==BigInt(t.budget)||state.deadline!==BigInt(Math.floor(t.deadline/1000)))throw new Error('Contract rules do not match this tender.');
 return {address,issuer:asHex(state.issuer),registered:Object.fromEntries(Array.from(state.eligible,([k,n])=>[asHex(k),Number(n)])),commitments:Object.fromEntries(Array.from(state.commitments,([k,v])=>[asHex(k),asHex(v)])),confirmed:Array.from(state.confirmed,([k,v])=>v?asHex(k):null).filter(Boolean),nominated:state.nominated,candidate:asHex(state.candidate),candidateAmount:Number(state.candidateAmount),finalized:state.finalized};
}
export async function verifyMidnightOpening(amount,salt,expected){
 if(!hex(salt)||!Number.isSafeInteger(amount)||amount<1)return false;
 const {pureCircuits}=await import('../contracts/midnight/runtime/index.js');
 return asHex(pureCircuits.openingCommitment(BigInt(amount),Buffer.from(salt,'hex')))===expected;
}
export function chooseCandidate(t,state){
 const commitments=Object.entries(state.commitments);
 if(!commitments.length||commitments.length!==t.bids.length||t.bids.some(b=>!b.reveal||!b.chainKey||state.commitments[b.chainKey]!==b.chainCommitment))throw new Error('All on-chain bidders must register and reveal their opening before nomination.');
 const winner=[...t.bids].sort((a,b)=>a.reveal.amount-b.reveal.amount||state.registered[a.chainKey]-state.registered[b.chainKey])[0];
 return {vendor:winner.vendor,key:winner.chainKey,amount:winner.reveal.amount};
}
