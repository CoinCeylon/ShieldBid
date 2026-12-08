import {CompiledContract} from '@midnightntwrk/midnight-js-protocol/v9/compact-js';
import {CostModel} from '@midnightntwrk/midnight-js-protocol/v9';
import {deployContract,findDeployedContract} from '@midnightntwrk/midnight-js-contracts';
import {dappConnectorProofProvider,dappConnectorWalletProviders,type DAppConnectorProvingAPI,type DAppConnectorWalletAPI} from '@midnightntwrk/midnight-js-dapp-connector-proof-provider';
import {indexerPublicDataProvider} from '@midnightntwrk/midnight-js-indexer-public-data-provider';
import {FetchZkConfigProvider} from '@midnightntwrk/midnight-js-fetch-zk-config-provider';
import {levelPrivateStateProvider} from '@midnightntwrk/midnight-js-level-private-state-provider';
import {createMidnightProviders} from '@midnightntwrk/midnight-js-utils';
import {Contract,pureCircuits,type Witnesses} from '../contracts/midnight/runtime/index.js';

export type MidnightConfig={queryURL:string;subscriptionURL:string;manifestHash:string};
type BidOpening={vendor:string;amount:number;nonce:string};
type State={issuer:Uint8Array;vendor:Uint8Array;opening?:BidOpening};
type Circuit='register'|'placeBid'|'nominate'|'attest'|'finalize';
const witnesses:Witnesses<State>={issuerSecret:({privateState})=>[privateState,privateState.issuer],vendorSecret:({privateState})=>[privateState,privateState.vendor]};
const binding=CompiledContract.make<Contract<State>,State>('ShieldBidTender',Contract<State>);
const witnessed=CompiledContract.withWitnesses(binding,witnesses);
type RemainingAssets=typeof witnessed extends CompiledContract.CompiledContract<Contract<State>,State,infer R>?R:never;
const compiledContract=CompiledContract.withCompiledFileAssets<Contract<State>,State,RemainingAssets>(witnessed,'/midnight');
const fresh=():State=>({issuer:crypto.getRandomValues(new Uint8Array(32)),vendor:crypto.getRandomValues(new Uint8Array(32))});
const bytes=(s:string)=>{if(!/^[0-9a-f]{64}$/i.test(s))throw new Error('Invalid 32-byte key.');return Uint8Array.from(s.match(/../g)??[],v=>parseInt(v,16));};
const hex=(b:Uint8Array)=>Array.from(b,v=>v.toString(16).padStart(2,'0')).join('');
type WalletAPI=DAppConnectorProvingAPI&DAppConnectorWalletAPI&{getConnectionStatus:()=>Promise<{status:string}>};
type Initial={name?:string;apiVersion?:string;connect:(network:'preprod')=>Promise<WalletAPI>};
function walletList():Initial[]{
 const value=(window as Window&{midnight?:Record<string,unknown>}).midnight??{};
 return Object.values(value).filter((v):v is Initial=>typeof v==='object'&&v!==null&&'connect'in v&&typeof v.connect==='function');
}
export async function createMidnightSession(config:MidnightConfig,password:string,username:string){
 if(password.length<16)throw new Error('Use a private-state passphrase of at least 16 characters.');
 const wallets=walletList();if(wallets.length!==1)throw new Error(wallets.length?'Keep one Midnight wallet extension active for this session.':'Install and unlock Lace.');
 const api=await wallets[0].connect('preprod');
 if((await api.getConnectionStatus()).status!=='connected')throw new Error('Midnight Preprod connection failed.');
 const {walletProvider,midnightProvider}=await dappConnectorWalletProviders(api);
 const zkConfigProvider=new FetchZkConfigProvider<Circuit>(new URL('/midnight/',location.origin).href.replace(/\/$/,''),{expectedManifestHash:config.manifestHash});
 const privateStateProvider=levelPrivateStateProvider<string,State>({privateStoragePasswordProvider:()=>password,accountId:String(await walletProvider.getCoinPublicKey()),midnightDbName:'shieldbid-'+username});
 const providers=createMidnightProviders({privateStateProvider,publicDataProvider:indexerPublicDataProvider({queryURL:new URL(config.queryURL,location.origin).href,subscriptionURL:new URL(config.subscriptionURL,location.origin.replace(/^http/,'ws')).href}),zkConfigProvider,proofProvider:await dappConnectorProofProvider(api,zkConfigProvider,CostModel.initialCostModel()),walletProvider,midnightProvider,config:{networkId:'preprod',ttlSeconds:3600}});
 const privateStateId='tender';
 async function state(address:string,create=false){
  const scoped=privateStateProvider.forContract(address);
  const existing=await scoped.get(privateStateId);
  if(existing)return existing;
  if(!create)throw new Error('Private state is missing. Restore the original wallet and browser profile.');
  const initial=fresh();await scoped.set(privateStateId,initial);return initial;
 }
 async function join(address:string){
  await state(address);
  return findDeployedContract(providers,{compiledContract,contractAddress:address,privateStateId});
 }
 return {
  async deploy(t:{id:string;budget:number;deadline:number}){
   const initialPrivateState=fresh();
   const tag=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('shieldbid:tender:'+t.id)));
   const result=await deployContract(providers,{compiledContract,privateStateId,initialPrivateState,args:[pureCircuits.issuerKey(initialPrivateState.issuer),BigInt(t.budget),BigInt(Math.floor(t.deadline/1000)),tag]});
   return result.contractAddress;
  },
  async saveBid(address:string,opening:BidOpening){const existing=await state(address);await privateStateProvider.forContract(address).set(privateStateId,{...existing,opening});},
  async loadBid(address:string){return (await state(address)).opening??null;},
  async key(address:string){return hex(pureCircuits.bidderKey(bytes(address),(await state(address,true)).vendor));},
  async opening(address:string,amount:number){const secret=(await state(address)).vendor,salt=pureCircuits.bidderSalt(bytes(address),secret);return {salt:hex(salt),commitment:hex(pureCircuits.openingCommitment(BigInt(amount),salt))};},
  async register(address:string,key:string){await (await join(address)).callTx.register(bytes(key));},
  async bid(address:string,amount:number){await (await join(address)).callTx.placeBid(BigInt(amount));},
  async nominate(address:string,key:string,amount:number){await (await join(address)).callTx.nominate(bytes(key),BigInt(amount));},
  async attest(address:string,amount:number){await (await join(address)).callTx.attest(BigInt(amount));},
  async finalize(address:string){await (await join(address)).callTx.finalize();},
 };
}
export type MidnightSession=Awaited<ReturnType<typeof createMidnightSession>>;
