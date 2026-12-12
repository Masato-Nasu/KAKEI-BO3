import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const app=read('app.js');
const helper=app.match(/\/\* BYOK_SESSION_START \*\/([\s\S]+?)\/\* BYOK_SESSION_END \*\//)[1];
const constants=app.split('\n').filter(s=>/^const (API_KEY_STORAGE_KEY|LEGACY_API_KEY_STORAGE_KEYS) =/.test(s)).join('\n');
const key='kakei-bo3-openai-api-key-v1';
const store=initial=>{const m=new Map(Object.entries(initial));return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)}};
const setup=(localStorage,sessionStorage)=>vm.runInNewContext(constants+'\n'+helper+'\n({getStoredOpenAIApiKey,setSessionKey})',{localStorage,sessionStorage,console});
test('migration retains only memory key, leaves household records intact',()=>{
 const local=store({[key]:'old-key',unrelated:'receipt-record'}),session=store({});
 const k=setup(local,session);
 assert.equal(k.getStoredOpenAIApiKey(),'old-key');
 assert.equal(local.getItem(key),null);assert.equal(local.getItem('unrelated'),'receipt-record');assert.equal(session.getItem(key),null);
 assert.equal(k.setSessionKey('new-key',true),true);assert.equal(session.getItem(key),'new-key');
 assert.equal(setup(local,session).getStoredOpenAIApiKey(),'new-key');
 assert.equal(k.setSessionKey('memory-key'),true);assert.equal(session.getItem(key),null);
 assert.equal(k.setSessionKey(''),true);assert.equal(k.getStoredOpenAIApiKey(),'');
});
test('blocked storage does not prevent current-tab use',()=>{
 const blocked={getItem(){throw Error()},setItem(){throw Error()},removeItem(){throw Error()}};
 const k=setup(blocked,blocked);assert.equal(k.getStoredOpenAIApiKey(),'');
 assert.equal(k.setSessionKey('key',true),false);assert.equal(k.getStoredOpenAIApiKey(),'key');
});
test('both network hops reject redirects and stale results are discarded',()=>{
 new vm.Script(app);
 assert.doesNotMatch(app,/localStorage\.setItem\(API_KEY_STORAGE_KEY/);
 assert.match(app,/if \(apiKey !== getStoredOpenAIApiKey\(\)\)/);
 assert.equal((app.match(/if \(apiKey !== getStoredOpenAIApiKey\(\)\)/g)||[]).length,2);
 for(const s of [app,read('functions/api/analyze.js')])assert.match(s,/redirect: 'error', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer'/);
 assert.match(read('index.html'),/gateRememberKey/);
});
