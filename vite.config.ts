import {defineConfig} from 'vite';
import {fileURLToPath} from 'node:url';
import wasm from 'vite-plugin-wasm';
const local=(path:string)=>fileURLToPath(new URL(path,import.meta.url));
export default defineConfig({
 plugins:[wasm()],
 resolve:{alias:[{find:/^events$/,replacement:local('./node_modules/events/events.js')},{find:/^assert$/,replacement:local('./node_modules/assert/build/assert.js')}]},
 build:{target:'esnext'},
 optimizeDeps:{exclude:['@midnight-ntwrk/compact-runtime','@midnightntwrk/ledger-v8','@midnightntwrk/ledger-v9','@midnightntwrk/onchain-runtime-v4']},
 server:{proxy:{'/api':{target:'http://127.0.0.1:4173',ws:true}}}
});
