const SDK='https://www.gstatic.com/firebasejs/11.10.0/';
let sdkPromise,firePromise;
export const userId=()=>window.flyingBirdAuth?.auth?.currentUser?.uid||null;
export const sdk=()=>sdkPromise??=import(SDK+'firebase-database.js');
const fire=()=>firePromise??=import(SDK+'firebase-firestore.js');
export const identity=()=>userId()||'guest';
const localKey=uid=>'highFlyCampaignV1:'+(uid?'uid:'+encodeURIComponent(uid):'guest');
const queueKey=uid=>'highFlyStoryPending:'+(uid?'uid:'+encodeURIComponent(uid):'guest');
const get=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))||fallback}catch{return fallback}};
function put(key,value){localStorage.setItem(key,JSON.stringify(value));}
function cacheProgress(uid,p){const old=get(localKey(uid),{});put(localKey(uid),{schema:1,selectedChapter:old.selectedChapter||'chapter-01',completed:p.completed>=1?['chapter-01']:[],claimedActs:[],prologueSeen:!!p.prologueSeen});window.dispatchEvent(new Event('highfly:campaign-progress'));}
export function progress(uid=userId()){return get(localKey(uid),{schema:1,completed:[],prologueSeen:false});}
export async function refreshProgress(){const uid=userId();if(!uid)return progress(null);const d=await sdk(),db=d.getDatabase(window.flyingBirdAuth.auth.app,window.flyingBirdGetRTDBURL());const snap=await d.get(d.ref(db,'campaignProgress/'+uid));if(userId()!==uid)throw Error('identity');if(snap.exists())cacheProgress(uid,snap.val());return progress(uid);}
export async function markProgress(uid,complete){
 if(userId()!==uid)throw Error('identity');
 if(!uid){cacheProgress(null,{completed:complete?1:progress(null).completed.length,prologueSeen:true});return;}
 const d=await sdk(),db=d.getDatabase(window.flyingBirdAuth.auth.app,window.flyingBirdGetRTDBURL());
 const result=await d.runTransaction(d.ref(db,'campaignProgress/'+uid),old=>({schema:1,completed:Math.max(old?.completed||0,complete?1:0),prologueSeen:true,updatedAt:d.serverTimestamp()}));
 if(userId()===uid)cacheProgress(uid,result.snapshot.val());
}
// Keep campaign credits when an older device saves the existing standard wallet.
export function mergeWallet(payload,cloud){const total=Math.max(0,Number(cloud?.storyCreditsTotal)||0),applied=Math.max(0,Number(payload.wallet?.storyCredits)||0);return {...payload,wallet:{...payload.wallet,coins:Math.max(0,Number(payload.wallet?.coins)||0)+Math.max(0,total-applied),storyCredits:Math.max(applied,total)}};}
export async function mergeProgress(uid,payload){const f=await fire(),db=window.flyingBirdAuth.db;if(userId()!==uid)throw Error('identity');let credits=0;await f.runTransaction(db,async tx=>{const ref=f.doc(db,'progress',uid),snap=await tx.get(ref),data=snap.data()||{};const merged=mergeWallet(payload,data);credits=merged.wallet.storyCredits;tx.set(ref,{...merged,updatedAt:f.serverTimestamp(),version:2},{merge:true});});if(userId()===uid)window.flyingBirdCampaignCredit?.(credits);}
window.flyingBirdCampaignMergeProgress=mergeProgress;
export async function award(runId,uid){
 if(userId()!==uid)throw Error('identity');
 if(!/^HFC-[A-Z2-9]{12}$|^SOLO-[a-f0-9-]{36}$/.test(runId))throw Error('run-id');
 let amount=0;
 if(!uid){
   const wallet=get('flyingBirdWallet',{}),claims=wallet.storyRuns||{};
   if(!claims[runId]){if(Object.keys(claims).length>=10000)throw Error('receipt-limit');amount=wallet.storyChapter1Awarded?15:50;wallet.coins=(Number(wallet.coins)||0)+amount;wallet.storyRuns={...claims,[runId]:true};wallet.storyChapter1Awarded=true;put('flyingBirdWallet',wallet);window.dispatchEvent(new CustomEvent('flyingbird:apply-progress',{detail:{wallet}}));}
 }else{
   const f=await fire(),db=window.flyingBirdAuth.db;let total=0;
   await f.runTransaction(db,async tx=>{const ref=f.doc(db,'progress',uid),snap=await tx.get(ref),data=snap.data()||{},claims=data.storyClaims||{};
     amount=0;total=Number(data.storyCreditsTotal)||0;if(claims[runId])return;
     if(Object.keys(claims).length>=10000)throw Error('receipt-limit');amount=data.storyChapter1Awarded?15:50;total+=amount;
     const wallet={...data.wallet,coins:(Number(data.wallet?.coins)||0)+amount,storyCredits:total};
     tx.set(ref,{wallet,storyCreditsTotal:total,storyChapter1Awarded:true,storyClaims:{...claims,[runId]:true},updatedAt:f.serverTimestamp()},{merge:true});
   });
   if(userId()===uid)window.flyingBirdCampaignCredit?.(total);
 }
 return amount;
}
export async function finish(runId,uid){
 if(userId()!==uid)throw Error('identity');
 const pending=get(queueKey(uid),[]);if(!pending.includes(runId))put(queueKey(uid),[...pending,runId]);
 await markProgress(uid,true);const amount=await award(runId,uid);
 put(queueKey(uid),get(queueKey(uid),[]).filter(x=>x!==runId));return amount;
}
export async function retryPending(){const uid=userId();for(const run of get(queueKey(uid),[])){if(userId()!==uid)return;await finish(run,uid);}}
window.HighFlyStoryBridge={sdk,userId,progress,refreshProgress,markProgress,retryPending,finish};
