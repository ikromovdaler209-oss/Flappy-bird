import {paintPipe,paintShard,paintScene} from '../src/campaign/story/art.js';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {fresh,step,enter,presence,validate,copy,eligibleWinners,obstacles,hazard,node,STEP,SCENES,WIDTH,HEIGHT,clamp} from '../src/campaign/story/engine.js';
import {TEXT,text,scenes} from '../src/campaign/story/text.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
function bot(s,p,tick){if(SCENES[s.phase])return tick%120<40?16:0;let tx=6500,ty=270;
 if(s.phase==='boss'){const n=node(s),h=hazard(s);tx=n?.x||450;ty=h.warning||h.active?h.gapY:n?.y||270;}
 else{ty=obstacles(s.phase).find(v=>v.x+v.w>p.x-15)?.cy||270;}
 let k=Math.abs(p.x-tx)>5?(p.x<tx?2:1):0;const vy=clamp((ty-p.y)*4,-180,180);if(p.vy>vy+8)k|=4;else if(p.vy<vy-8)k|=8;return k;
}
for(const count of [1,2]){
 const s=fresh(count);for(let tick=0;tick<120*240&&!['won','lost'].includes(s.phase);tick++)step(s,s.players.map(p=>bot(s,p,tick)),tick*STEP*1000);
 assert.equal(s.phase,'won');assert.equal(s.bossStep,3);assert.equal(eligibleWinners(s).length,count);assert(validate(s));
}
{
 const s=fresh(1,true),p=s.players[0];p.x=600;p.y=270;step(s,[0],0);assert.equal(p.score,1);p.x=400;step(s,[0],1);p.x=600;step(s,[0],2);assert.equal(p.score,1,'A pipe cannot be farmed by reversing');
 p.x=510;p.y=40;step(s,[0],3);assert.equal(s.phase,'lost','Day collisions lose the run');
 const n=fresh(1,true);enter(n,'night');n.players[0].x=510;n.players[0].y=40;step(n,[0],3);assert.equal(n.phase,'lost','Night collision must not trigger successful ending');
}
{
 const s=fresh(2,true);s.players[0].alive=false;presence(s,0,false,1000);presence(s,0,true,20000);assert.equal(s.players[0].alive,false,'Reconnect cannot resurrect');
 presence(s,1,false,1000);presence(s,1,true,31001);assert.equal(s.players[1].eligible,false);s.phase='won';assert.deepEqual(eligibleWinners(s),[0],'Dead but connected participant receives team completion');
 const r=fresh(2,true);presence(r,0,false,1000);presence(r,0,true,30999);assert.equal(r.players[0].eligible,true);assert.equal(r.players[0].connected,true);
}
{
 const s=fresh(1,true);s.players[0].x=200;s.players[0].y=300;step(s,[4],0);assert(s.players[0].vy<0);for(let i=0;i<20;i++)step(s,[4],i*8);const power=s.players[0].wingPower;step(s,[0],200);assert(s.players[0].wingPower<power);assert(s.players[0].wingPower>0);
 const bad=copy(s);bad.players[0].x=Infinity;assert(!validate(bad));bad.players[0].x=12;bad.players[0].passed=[0,0];assert(!validate(bad));
}
for(const row of Object.values(TEXT))for(const lang of ['RU','EN','ZH','ES','PT'])assert.equal(typeof row[lang],'string');
// Run real reward and progress functions with transactional in-memory Firebase adapters.
const stores=new Map(),docs=new Map(),rtdb=new Map();let uid='alpha',clock=1000,credit=0,fail=false;
const merge=(a,b)=>{const c={...a};for(const[k,v]of Object.entries(b))c[k]=v&&typeof v==='object'&&!Array.isArray(v)?merge(c[k]||{},v):v;return c};
let queue=Promise.resolve();
const mockFire={doc:(_db,...p)=>p.join('/'),serverTimestamp:()=>clock,runTransaction:(_db,fn)=>{const job=queue.then(async()=>{if(fail)throw Error('offline');let pending;await fn({get:async ref=>({data:()=>docs.get(ref)}),set:(ref,v)=>pending=[ref,merge(docs.get(ref)||{},v)]});if(pending)docs.set(...pending);});queue=job.catch(()=>{});return job;}};
const mockDB={getDatabase:()=>({}),ref:(_db,p)=>p,serverTimestamp:()=>clock,get:async p=>({exists:()=>rtdb.has(p),val:()=>rtdb.get(p)}),runTransaction:async(p,fn)=>{if(fail)throw Error('offline');const v=fn(rtdb.get(p));rtdb.set(p,v);return{snapshot:{val:()=>v}}}};
const w={flyingBirdAuth:{auth:{get currentUser(){return uid?{uid}:null},app:{}},db:{}},flyingBirdGetRTDBURL:()=>'',flyingBirdCampaignCredit:n=>{credit=n},dispatchEvent(){}};
const bctx={window:w,localStorage:{getItem:k=>stores.get(k)??null,setItem:(k,v)=>stores.set(k,v)},Event:class{},CustomEvent:class{},mockFire,mockDB,console};vm.createContext(bctx);
let bridge=read('src/campaign/story/bridge.js').replace(/export /g,'').replace("sdkPromise??=import(SDK+'firebase-database.js')","Promise.resolve(mockDB)").replace("firePromise??=import(SDK+'firebase-firestore.js')","Promise.resolve(mockFire)");
vm.runInContext(bridge+';globalThis.api={award,finish,mergeProgress,mergeWallet,progress,refreshProgress,retryPending};',bctx);const api=bctx.api;
const first='SOLO-00000000-0000-0000-0000-000000000001',second='SOLO-00000000-0000-0000-0000-000000000002';
docs.set('progress/alpha',{wallet:{coins:100,owned:[4]},cfg:{lang:'RU'}});
assert.equal(await api.finish(first,'alpha'),50);assert.equal(await api.finish(first,'alpha'),0);assert.equal(docs.get('progress/alpha').wallet.coins,150);
await Promise.all([api.finish(second,'alpha'),api.finish(second,'alpha')]);assert.equal(docs.get('progress/alpha').wallet.coins,165);assert.equal(credit,65);
await api.mergeProgress('alpha',{wallet:{coins:100,owned:[4],storyCredits:0},cfg:{lang:'EN'},save:{}});assert.equal(docs.get('progress/alpha').wallet.coins,165);assert(docs.get('progress/alpha').storyClaims[first]);
await api.mergeProgress('alpha',{wallet:{coins:125,storyCredits:65},cfg:{},save:{}});assert.equal(docs.get('progress/alpha').wallet.coins,125,'Saving after spending must not re-credit reward');
fail=true;await assert.rejects(()=>api.finish('SOLO-00000000-0000-0000-0000-000000000003','alpha'));assert(JSON.parse(stores.get('highFlyStoryPending:uid:alpha')).length>0);fail=false;await api.retryPending();assert.equal(JSON.parse(stores.get('highFlyStoryPending:uid:alpha')).length,0);
uid='beta';await assert.rejects(()=>api.award(first,'alpha'));assert.equal(docs.has('progress/beta'),false);uid=null;stores.set('flyingBirdWallet',JSON.stringify({coins:7}));assert.equal(await api.finish(first,null),50);assert.equal(await api.finish(first,null),0);assert.equal(JSON.parse(stores.get('flyingBirdWallet')).coins,57);
// Player UI smoke test against strict IDs and a Canvas mock (not a browser test).
const html=read('story.html'),ids=new Set([...html.matchAll(/id="([^"]+)"/g)].map(x=>x[1]));
const elements={},events={},buttons=[1,2,4,8].map(n=>({dataset:{input:String(n)},classList:{add(){},remove(){}},setAttribute(){},setPointerCapture(){}}));let raf,now=0,awards=0;
const g=new Proxy({createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]??((...args)=>{for(const a of args)if(typeof a==='number')assert(Number.isFinite(a))}),set:(o,k,v)=>(o[k]=v,true)});
const el=id=>{assert(ids.has(id),id);return elements[id]??={style:{},classList:{toggle(){},remove(){}},parentElement:{},value:'',setAttribute(){},getContext:()=>g,getBoundingClientRect:()=>({width:900,height:540}),click(){this.onclick?.()}}};
const parent={location:{origin:'https://game.test'},HighFlyStoryBridge:{userId:()=>null,progress:()=>({prologueSeen:false}),markProgress:async()=>{},finish:async()=>{awards++;return 50}},flyingBirdTrainingArt:()=>true,postMessage(){}};
const ui={console,parent,location:{origin:'https://game.test',search:'?mode=solo&lang=RU'},URLSearchParams,innerWidth:900,innerHeight:540,devicePixelRatio:1,performance:{now:()=>now},crypto:{randomUUID:()=>first.slice(5)},localStorage:{getItem:()=>null},matchMedia:()=>({matches:false}),document:{getElementById:el,querySelectorAll:()=>buttons,documentElement:{},addEventListener(n,f){events[n]=f}},addEventListener:(n,f)=>events[n]=f,requestAnimationFrame:f=>raf=f,paintPipe,paintScene,paintShard,fresh,step,copy,validate,obstacles,hazard,node,eligibleWinners,SCENES,STEP,WIDTH,HEIGHT,clamp,text,scenes,StoryRoom:class{}};ui.window=ui;vm.createContext(ui);
const uiCode=read('src/campaign/story/player.js').replace(/^import .*;\n/gm,'');await vm.runInContext('(async()=>{'+uiCode+';window.inspect={get:()=>state,set:v=>state=v,keys,terminal};})()',ui);
el('soloStart').onclick();assert.equal(ui.inspect.get().phase,'prologue');
now+=17;raf(now);el('continue').click();
for(let i=0;i<26;i++){now+=17;raf(now);}
assert.equal(ui.inspect.get().frame,1,'Early Continue is retained until the next cutscene shot can open');
el('pause').click();now+=17;raf(now);assert.equal(el('sceneArt').hidden,true);
el('continue').click();now+=17;raf(now);assert.equal(el('sceneArt').hidden,false);const completed=fresh();completed.phase='won';ui.inspect.set(completed);await ui.inspect.terminal();await Promise.resolve();assert.equal(awards,1);await ui.inspect.terminal();assert.equal(awards,1);
console.log('PASS story: full solo/co-op simulation, boss, unique pipes, both collision losses, reconnect/death/eligibility, wing easing, 5 locales, transactional 50/15 rewards, duplicates, offline retry, UID isolation, stale credits, player UI smoke');
// Two transport instances share an in-memory RTDB. Tests actual room code, listeners,
// input freshness and authority transfer; Firebase permissions are tested separately.
let netClock=1800000000000;const dbTree={},subscriptions=[],transportErrors=[];
const fetchPath=p=>p.split('/').reduce((o,k)=>o?.[k],dbTree);
const serverValues=v=>v&&typeof v==='object'?(v['.sv']==='timestamp'?netClock:Object.fromEntries(Object.entries(v).map(([k,n])=>[k,serverValues(n)]))):v;
const snapshot=p=>({val:()=>p==='.info/connected'?true:p==='.info/serverTimeOffset'?0:structuredClone(fetchPath(p)??null),exists:()=>fetchPath(p)!=null});
function assign(p,v){let o=dbTree;const parts=p.split('/');for(const k of parts.slice(0,-1))o=o[k]??={};o[parts.at(-1)]=serverValues(v);for(const sub of [...subscriptions])if(p.startsWith(sub.p)||sub.p.startsWith(p))sub.cb(snapshot(sub.p));}
const transportSDK={getDatabase:()=>({}),ref:(_db,p)=>p,serverTimestamp:()=>({'.sv':'timestamp'}),get:async p=>snapshot(p),set:async(p,v)=>assign(p,v),update:async(p,patch)=>assign(p,{...fetchPath(p),...patch}),runTransaction:async(p,fn)=>{const next=fn(fetchPath(p)??null);if(next===undefined)return{committed:false};assign(p,next);return{committed:true,snapshot:snapshot(p)};},onDisconnect:()=>({update:async()=>{},cancel:async()=>{}}),onValue:(p,cb)=>{const sub={p,cb};subscriptions.push(sub);cb(snapshot(p));return()=>subscriptions.splice(subscriptions.indexOf(sub),1);}};
function client(id){const c={console,crypto:{getRandomValues:bytes=>bytes.fill(0)},Uint8Array,Date:{now:()=>netClock},sdk:async()=>transportSDK,progress:()=>({prologueSeen:false}),userId:()=>id,validate,copy,presence,localStorage:{getItem:()=>null,setItem(){}},setInterval:()=>1,clearInterval(){},window:{flyingBirdAuth:{auth:{currentUser:{isAnonymous:false},app:{}}},flyingBirdGetRTDBURL:()=>''}};vm.createContext(c);vm.runInContext(read('src/campaign/story/network.js').replace(/^import .*;\n/gm,'').replace(/export /g,'')+';globalThis.Client=StoryRoom;',c);return new c.Client(()=>{},e=>transportErrors.push(e));}
const host=client('host'),peer=client('peer');await host.open();await peer.open(host.code);await Promise.resolve();await Promise.resolve();assert(host.isAuthority());assert.equal(peer.slot,1);await host.start(fresh(2));assert(validate(peer.snapshot()));host.input=6;await host.pulse();assert.equal(peer.inputs()[0],6);
host.connected=false;await transportSDK.update(host.own,{connected:false,seenAt:netClock});await Promise.resolve();await Promise.resolve();assert(peer.isAuthority(),'Remaining player takes authority');const restored=peer.snapshot();peer.reconcile(restored);assert.equal(restored.players[0].connected,false);netClock+=30001;peer.reconcile(restored);assert.equal(restored.players[0].eligible,false);assert.equal(restored.players[0].alive,false);await peer.close();await host.close();assert.equal(transportErrors.length,0);
console.log('PASS in-memory RTDB transport: two clients join/start, input replication, authority failover, expired reconnect eligibility and cleanup');
