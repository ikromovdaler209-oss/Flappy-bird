import {fresh,step,copy,validate,obstacles,hazard,node,eligibleWinners,SCENES,STEP,WIDTH,HEIGHT,clamp} from './engine.js';
import {text,scenes} from './text.js';
// Reuse the parent's authenticated Firebase app and wallet bridge, never initialize a second account.
const parentBridge=await parentImport();
async function parentImport(){if(parent===window||parent.location.origin!==location.origin)throw Error('Open from High Fly campaign');return parent.HighFlyStoryBridge;}
import {StoryRoom} from './network.js';
const $=id=>document.getElementById(id),query=new URLSearchParams(location.search),lang=query.get('lang')||'EN',mode=query.get('mode')==='coop'?'coop':'solo',t=k=>text(lang,k);
// Network helpers refer to this window; point only at the existing parent account services.
window.HighFlyStorySDK=parentBridge.sdk;window.flyingBirdAuth=parent.flyingBirdAuth;window.flyingBirdGetRTDBURL=parent.flyingBirdGetRTDBURL;
if(!parentBridge)throw Error('Campaign bridge unavailable');
const uid=parentBridge.userId(),canvas=$('world'),ctx=canvas.getContext('2d'),keys=new Set(),pointers=new Map();
let state=null,previous=null,net=null,runId=null,slot=0,acc=0,last=0,camera=0,paused=false,done=false,saving=false,saved=false,closed=false,frameMark='',nextTimer=0,terminalBusy=false,publishAt=0,lastRoomSeq=-1,sceneMarked=false,oldAuthority=false,errorText='',receivedAt=0,renderAt=0,cameraAt=0;const wingRender=[0,0];
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches||parent.flyingBirdTrainingSettings?.().reducedMotion;
const map={KeyA:1,ArrowLeft:1,KeyD:2,ArrowRight:2,KeyW:4,Space:4,ArrowUp:4,KeyS:8,ArrowDown:8};
const input=()=>{let n=0;for(const key of keys)n|=map[key]||0;for(const n2 of pointers.values())n|=n2;if(performance.now()<nextTimer)n|=16;return n;};
function clear(){keys.clear();pointers.clear();nextTimer=0;document.querySelectorAll('[data-input]').forEach(b=>b.classList.remove('held'));if(net)net.input=0;}
function error(e){errorText=t('error')+' '+String(e?.code||e?.message||'').slice(0,90);$('netError').textContent=errorText;}
for(const [id,k] of Object.entries({title:'title',lobbyTitle:'title',pause:'pause',exit:'back',rotateExit:'back',rotateText:'rotate',rotateHint:mode==='coop'?'coopPause':'pause',soloStart:'start',create:'create',join:'join',restore:'restore',coopStart:'start',continue:'next',again:'retry',save:'pending',up:'up',controls:'controls'}))$(id).textContent=t(k);
$('code').placeholder=t('code');$('code').setAttribute('aria-label',t('code'));$('hint').textContent=t(matchMedia('(pointer:coarse)').matches?'touch':'controls');document.documentElement.lang=({RU:'ru',EN:'en',ZH:'zh',ES:'es',PT:'pt'})[lang]||'en';document.title='High Fly — '+t('title');
$('create').hidden=mode!=='coop';$('join').parentElement.hidden=mode!=='coop';$('soloStart').hidden=mode!=='solo';
const ticket=uid?localStorage.getItem('highFlyStoryRoom:'+uid):null;if(mode==='coop'&&ticket){$('restore').hidden=false;$('restore').onclick=()=>connect(ticket);}
function resize(){const r=canvas.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,2);canvas.width=Math.max(1,r.width*d);canvas.height=Math.max(1,r.height*d);if(innerHeight>innerWidth){clear();if(mode==='solo'&&state&&!done)paused=true;}}
function startSolo(){clear();state=fresh(1,!!parentBridge.progress(uid).prologueSeen);previous=copy(state);runId='SOLO-'+crypto.randomUUID();slot=0;acc=0;last=performance.now();camera=0;done=false;saved=false;paused=false;frameMark='';sceneMarked=false;terminalBusy=false;$('lobby').hidden=true;$('again').hidden=true;$('save').hidden=true;}
async function connect(code=null){if(net)return;const n=new StoryRoom(changed,error);net=n;try{await n.open(code);slot=n.slot;runId=n.code;$('roomCode').textContent=t('code')+': '+n.code;$('create').disabled=true;$('join').disabled=true;$('restore').hidden=true;changed(n);}catch(e){error(e);await n.close();net=null;}}
function changed(n){if(closed||!n.room)return;
 $('coopStart').hidden=n.slot!==0||n.room.phase!=='lobby';$('coopStart').disabled=!n.room.slots?.[1]?.connected;
 if(n.room.phase==='lobby'){$('hint').textContent=t('waiting');return;}
 const authoritative=n.isAuthority(),remote=n.snapshot();
 if(remote&&(!state||!authoritative||!oldAuthority)&&n.room.state.seq>lastRoomSeq){previous=state?copy(state):copy(remote);state=remote;lastRoomSeq=n.room.state.seq;receivedAt=performance.now();}
 oldAuthority=authoritative;
 if(state){$('lobby').hidden=true;if(['won','lost'].includes(n.room.phase)&&!terminalBusy)finishUI();}
}
$('soloStart').onclick=startSolo;$('create').onclick=()=>connect();$('join').onclick=()=>connect($('code').value);$('coopStart').onclick=async()=>{try{state=fresh(2,[0,1].every(i=>net.room.slots?.[i]?.prologueSeen===true));previous=copy(state);await net.start(state);$('lobby').hidden=true;}catch(e){error(e)}};
function next(){if(!state)return;if(paused){paused=false;last=performance.now();acc=0;clear();return;}nextTimer=performance.now()+300;}
$('continue').onclick=next;
$('pause').onclick=()=>{clear();if(mode==='solo'&&state&&!done){paused=!paused;acc=0;last=performance.now();}else if(mode==='coop'){$('hint').textContent=t('coopPause');errorText=t('coopPause');}};
$('again').onclick=async()=>{clear();if(mode==='solo')startSolo();else{await net?.close();net=null;state=null;previous=null;done=false;saved=false;terminalBusy=false;oldAuthority=false;lastRoomSeq=-1;frameMark='';$('dialog').hidden=true;$('lobby').hidden=false;$('create').disabled=false;$('join').disabled=false;$('coopStart').hidden=true;$('roomCode').textContent='';}};
async function save(){if(saving||saved||!state||state.phase!=='won'||!eligibleWinners(state).includes(slot))return;saving=true;try{const amount=await parentBridge.finish(runId,uid);saved=true;$('save').hidden=true;$('dialogText').textContent=t('saved')+(amount?' · +'+amount+' '+t('coins'):'');}catch(e){$('save').hidden=false;$('dialogText').textContent=t('pending');error(e);}finally{saving=false;}}
$('save').onclick=save;
function finishUI(){if(done||!state)return;done=true;clear();$('dialog').hidden=false;$('dialogTitle').textContent=t(state.phase==='won'?'win':'lost');$('continue').hidden=true;$('again').hidden=false;$('dialogText').textContent='';$('sceneArt').hidden=true;if(state.phase==='won'){if(eligibleWinners(state).includes(slot))save();else $('dialogText').textContent=t('excluded');}}
async function exit(){if(closed)return;closed=true;clear();net?.close();parent.postMessage({type:'highfly:close-story'},location.origin);}
$('exit').onclick=exit;$('rotateExit').onclick=exit;addEventListener('pagehide',()=>net?.close());
addEventListener('keydown',e=>{if(e.target.closest('input,textarea,[contenteditable=true]')||e.ctrlKey||e.metaKey||e.altKey)return;if(map[e.code]){e.preventDefault();keys.add(e.code);}if(e.code==='Enter'&&!e.repeat&&!e.target.closest('button')){e.preventDefault();next();}if(e.code==='Escape'&&!e.repeat)$('pause').click();});addEventListener('keyup',e=>keys.delete(e.code));
for(const b of document.querySelectorAll('[data-input]')){b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);pointers.set(e.pointerId,Number(b.dataset.input));b.classList.add('held');};const release=e=>{pointers.delete(e.pointerId);b.classList.remove('held');};b.onpointerup=release;b.onpointercancel=release;b.onlostpointercapture=release;}
addEventListener('blur',()=>{clear();if(mode==='solo'&&state&&!done)paused=true;});document.addEventListener('visibilitychange',()=>{if(document.hidden){clear();if(mode==='solo'&&state&&!done)paused=true;}});addEventListener('resize',resize);
function bird(p,x,y,skin=null){ctx.save();ctx.translate(x,y);ctx.scale(p.dir,1);const wing=Math.sin(p.wingPhase)*(reduced?(.8+1.2*p.wingPower):(1.2+1.8*p.wingPower));let drawn=false;try{drawn=parent.flyingBirdTrainingArt(ctx,wing,state?.elapsed||0,skin);}catch{}if(!drawn){ctx.fillStyle='#ffd23f';ctx.fillRect(-12,-9,24,18);ctx.fillStyle='#ff871b';ctx.fillRect(-8,-2+wing,12,6);ctx.fillStyle='#fff';ctx.fillRect(5,-6,5,5);}ctx.restore();}
function city(night){try{if(parent.flyingBirdStoryBackdrop?.(ctx,!night,state?.elapsed||0,camera))return;}catch{}const gradient=ctx.createLinearGradient(0,0,0,HEIGHT);gradient.addColorStop(0,night?'#11142c':'#4d94d4');gradient.addColorStop(1,night?'#614268':'#c9e4e8');ctx.fillStyle=gradient;ctx.fillRect(0,0,WIDTH,HEIGHT);ctx.fillStyle=night?'#e4e3c8':'#ffe4a0';ctx.beginPath();ctx.arc(760,85,28,0,7);ctx.fill();for(let i=-1;i<15;i++){const x=i*86-(camera*.2%86),h=85+(i*31+110)%95;ctx.fillStyle=night?'#252741':'#7695b2';ctx.fillRect(x,HEIGHT-h,65,h);ctx.fillStyle=night?'#d4ad6c':'#cde4e4';for(let j=0;j<3;j++)ctx.fillRect(x+12+j*15,HEIGHT-h+20,5,9);}ctx.fillStyle='#383c43';ctx.fillRect(0,HEIGHT-12,WIDTH,12);}
function sceneArt(){
 const c=$('sceneArt'),g=c.getContext('2d'),phase=state.phase,f=state.frame;
 g.clearRect(0,0,600,140);g.fillStyle=phase==='sunset'?'#885d58':phase==='storm'?'#171d37':'#234358';g.fillRect(0,0,600,140);
 g.fillStyle='#c7b18a';for(let i=0;i<20;i++)g.fillRect((i*83+f*17)%600,(i*37)%95,2,2);
 g.fillStyle='#202637';for(let i=0;i<10;i++)g.fillRect(i*67,90-(i%3)*12,42,70);
 const actor=(x,y,skin,dir=1)=>{g.save();g.translate(x,y);g.scale(dir*1.7,1.7);try{parent.flyingBirdTrainingArt(g,0,0,skin);}catch{}g.restore();};
 if(phase==='prologue'){g.strokeStyle='#cfb675';g.lineWidth=4;g.beginPath();g.arc(300,65,38,0,7);g.stroke();g.beginPath();g.moveTo(300,30);g.lineTo(310,65);g.lineTo(290,65);g.closePath();g.fillStyle='#ded1a6';g.fill();actor(190,75,3);actor(410,75,2,-1);}
 else if(phase==='sunset'){actor(260,75,null);actor(345,75,2,-1);actor(445,85,parent.flyingBirdFriendSkinPalette?.findIndex(s=>s.name==='ROYAL RAVEN')??0,-1);}
 else{g.strokeStyle='#e0d3ff';g.lineWidth=3;g.beginPath();g.moveTo(90,0);g.lineTo(250,55);g.lineTo(200,80);g.lineTo(400,110);g.lineTo(540,20);g.stroke();if(f<4){actor(300-f*25,70,null);actor(370+f*20,50,2,-1);}else actor(460,55,parent.flyingBirdFriendSkinPalette?.findIndex(s=>s.name==='ARCTIC OWL')??3,-1);}
}
function paint(){ctx.setTransform(canvas.width/WIDTH,0,0,canvas.height/HEIGHT,0,0);const phase=state?.phase||'day',night=['night','boss','storm','won'].includes(phase);city(night);
 if(!state)return;
 const focus=state.players[slot]?.alive?slot:state.players.findIndex(p=>p.alive&&p.connected),lead=state.players[Math.max(0,focus)];const target=['day','night'].includes(phase)?clamp(lead.x-280,0,5800):0;const cameraDt=Math.min(.05,Math.max(0,(performance.now()-cameraAt)/1000));cameraAt=performance.now();camera+=(target-camera)*(1-Math.exp(-8*cameraDt));
 if(phase==='day'||phase==='night'){for(const p of obstacles(phase)){const x=p.x-camera;ctx.fillStyle=night?'#6b4d72':'#4aa768';ctx.fillRect(x,0,p.w,p.cy-p.gap/2);ctx.fillRect(x,p.cy+p.gap/2,p.w,HEIGHT);ctx.strokeStyle='#233b37';ctx.lineWidth=3;ctx.strokeRect(x,0,p.w,p.cy-p.gap/2);ctx.strokeRect(x,p.cy+p.gap/2,p.w,HEIGHT-p.cy-p.gap/2);}if(phase==='day'&&camera<300){bird({dir:1,wingPhase:0,wingPower:0},300-camera,380,2);bird({dir:-1,wingPhase:0,wingPower:0},360-camera,380,parent.flyingBirdFriendSkinPalette?.findIndex(s=>s.name==='ROYAL RAVEN')??0);ctx.fillStyle='#fff';ctx.font='14px system-ui';ctx.fillText(t('lira'),270-camera,360);ctx.fillText(t('rook'),335-camera,400);}}
 if(phase==='boss'){camera=0;const h=hazard(state);ctx.fillStyle=h.active?'#b681e855':'#dec38b22';ctx.fillRect(0,0,WIDTH,h.gapY-h.gap/2);ctx.fillRect(0,h.gapY+h.gap/2,WIDTH,HEIGHT);ctx.strokeStyle=h.active?'#d6c1ff':'#b69972';ctx.setLineDash(h.warning?[8,8]:[]);ctx.strokeRect(0,h.gapY-h.gap/2,WIDTH,h.gap);ctx.setLineDash([]);
 ctx.save();ctx.translate(450,130);ctx.rotate(Math.sin(state.phaseAge)*.15);ctx.fillStyle='#25172f';ctx.beginPath();ctx.moveTo(0,-62);ctx.lineTo(75,0);ctx.lineTo(22,65);ctx.lineTo(-66,18);ctx.closePath();ctx.fill();ctx.strokeStyle='#d8c0ff';ctx.lineWidth=3;ctx.stroke();ctx.fillStyle='#d2abff';ctx.fillRect(-25,-3,16,8);ctx.fillRect(10,-3,16,8);ctx.restore();const n=node(state);if(n){ctx.strokeStyle='#ffda72';ctx.lineWidth=5;ctx.beginPath();ctx.arc(n.x,n.y,45,0,Math.PI*2);ctx.stroke();ctx.fillStyle='#ffda72';ctx.fillRect(n.x-25,n.y+58,50*Math.min(1,state.charged[state.bossStep]/(state.players.length===2?1.6:.9)),6);}}
 if(SCENES[phase]){if(phase==='storm'){ctx.strokeStyle='#e6dcff';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(50,40);ctx.lineTo(250,140);ctx.lineTo(210,210);ctx.lineTo(550,290);ctx.lineTo(800,90);ctx.stroke();}ctx.fillStyle='#efd8a0';ctx.font='bold 22px system-ui';ctx.fillText(phase==='prologue'?'HIGH FLY':t('title'),30,55);}
 const remote=net&&!net.isAuthority(),alpha=remote?clamp((performance.now()-receivedAt)/100,0,1):clamp(acc/STEP,0,1);const renderDt=Math.min(.05,Math.max(0,(performance.now()-renderAt)/1000));renderAt=performance.now();
 state.players.forEach((p,i)=>{if(!p.alive||!p.connected)return;const before=previous?.players[i]||p,blend=previous?.phase===state.phase?alpha:1;wingRender[i]=(wingRender[i]+2*Math.PI*(3+6*p.wingPower)*renderDt)%(2*Math.PI);ctx.globalAlpha=i===slot?1:.6;bird({...p,wingPhase:wingRender[i]},before.x+(p.x-before.x)*blend-camera,before.y+(p.y-before.y)*blend,net?.room?.slots?.[i]?.skin??null);});ctx.globalAlpha=1;
}
function ui(){if(!state)return;const p=state.players[slot],score=Math.max(...state.players.map(x=>x.score));$('hud').textContent=(net&&!net.connected?t('offline'):!p.eligible?t('excluded'):!p.alive?t('spectate'):phaseLabel())+' · '+Math.floor(state.elapsed)+'s'+(errorText?' · '+errorText:'');
 function phaseLabel(){return state.phase==='boss'?t('boss')+' '+state.bossStep+'/3':t('title')+' · '+score+'/'+(state.phase==='night'?15:10);}
 if(done)return;
 if(paused){$('dialog').hidden=false;$('dialogTitle').textContent=t('pause');$('dialogText').textContent=t('controls');$('continue').hidden=false;$('continue').textContent=t('resume');return;}
 $('sceneArt').hidden=!SCENES[state.phase];
 if(SCENES[state.phase]){sceneArt();const mark=state.phase+':'+state.frame;if(frameMark!==mark){clear();frameMark=mark;}$('dialog').hidden=false;$('dialogTitle').textContent=state.phase==='storm'?t('boss'):t('title');$('dialogText').textContent=t(scenes[state.phase][state.frame]);$('continue').hidden=false;$('continue').textContent=t('next');$('subtitle').textContent='';}
 else{$('dialog').hidden=true;let key;if(state.phase==='day'){key='d'+([7,5,3,1].find(n=>score>=n)||0);}else if(state.phase==='night'){key='n'+([13,10,8,5,2].find(n=>score>=n)||0);}else key='bossHint';$('subtitle').textContent=t(key);}
 if(state.phase==='sunset'&&state.frame===0)$('dialogText').textContent=t('d10')+'\n\n'+t('s0');
}
async function terminal(){if(terminalBusy||done)return;terminalBusy=true;try{if(net){if(await net.terminal(state))finishUI();}else finishUI();}catch(e){error(e);}finally{terminalBusy=false;}}
function loop(now){if(closed)return;const dt=last?Math.min(.05,(now-last)/1000):0;last=now;
 if(parentBridge.userId()!==uid){errorText=t('error');clear();exit();return;}
 if(net)net.input=paused?0:input();
 if(state&&!done&&!paused&&(!net||net.isAuthority())){
  if(net)net.reconcile(state);acc+=dt;
  while(acc>=STEP){previous=copy(state);step(state,net?net.inputs().map((k,i)=>i===slot?input():k):[input()],net?net.now():Date.now());acc-=STEP;}
  if(['won','lost'].includes(state.phase))terminal();else if(net&&now-publishAt>100){publishAt=now;net.publish(state);}
 }
 if(state&&!sceneMarked&&state.phase==='day'){sceneMarked=true;parentBridge.markProgress(uid,false).catch(error);}
 paint();ui();requestAnimationFrame(loop);
}
resize();requestAnimationFrame(loop);
