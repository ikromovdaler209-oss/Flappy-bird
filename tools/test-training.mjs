import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const root=new URL('../',import.meta.url),read=p=>readFileSync(new URL(p,root),'utf8');
const html=read('training.html'),source=html.match(/<script>([\s\S]*?)<\/script>/)[1];
new vm.Script(source);
function harness(lang='RU',reduced=false){
 const elements={},events={},buttons=[],ids=new Set([...html.matchAll(/id="([^"]+)"/g)].map(x=>x[1]));let balance=0;
 const context=new Proxy({save(){balance++},restore(){balance--;assert(balance>=0)},get balance(){return balance}},{get:(o,k)=>k in o?o[k]:(...args)=>{for(const v of args)if(typeof v==='number')assert(Number.isFinite(v))},set:(o,k,v)=>(o[k]=v,true)});
 const el=id=>{assert(ids.has(id),'Unknown DOM id '+id);return elements[id]??={style:{},textContent:'',getContext:()=>context,getBoundingClientRect:()=>({width:1200,height:650})}};
 for(const action of ['left','right','dive','rise'])buttons.push({dataset:{action},handlers:{},classList:{add(){},remove(){}},addEventListener(n,f){this.handlers[n]=f},setPointerCapture(){}});
 const denied=()=>{throw Error('Training must not write saves or call network')};
 const env={console,Math,Set,Map,Number,URLSearchParams,devicePixelRatio:1,NodeFilter:{SHOW_TEXT:4},location:{search:'?lang='+lang,origin:'https://game.test'},matchMedia:q=>({matches:reduced&&q.includes('reduced-motion')}),performance:{now:()=>0},requestAnimationFrame(){},fetch:denied,localStorage:new Proxy({},{get:()=>denied}),document:{documentElement:{},getElementById:el,querySelectorAll:s=>s==='[aria-label]'?[]:buttons,createTreeWalker:()=>({nextNode:()=>null}),addEventListener(n,f){events[n]=f},body:{matches:()=>false}}};
 env.window=env;env.parent=env;env.addEventListener=(n,f)=>events[n]=f;
 const c=vm.createContext(env),run=s=>vm.runInContext(s,c);run(read('src/game/flight.js'));run(source);
 const key=code=>events.keydown({code,target:env.document.body,preventDefault(){}}),release=code=>events.keyup({code});
 const setup=()=>run('start();bird.x=1940;bird.y=700;syncRender()'),ticks=n=>run(`for(let i=0;i<${n};i++)step(STEP)`);
 return {run,env,events,buttons,key,release,setup,ticks,context};
}
for(const lang of ['RU','EN','ZH','ES','PT']){
 const h=harness(lang),{run,key,release,setup,ticks}=h;
 setup();key('KeyW');ticks(24);const up=run('bird.vy');assert(up<0);setup();key('KeyS');ticks(24);assert.equal(run('bird.vy'),-up);
 setup();key('KeyW');key('Space');ticks(12);release('KeyW');assert(run("held('rise')"));release('Space');assert(!run("held('rise')"));
 setup();key('KeyW');key('KeyS');ticks(12);assert(Math.abs(run('bird.vy')-35)<1e-6);
 setup();key('KeyW');ticks(36);assert(run('wingPower')>.9);const power=run('wingPower');release('KeyW');ticks(1);assert(run('wingPower')<power&&run('wingPower')>.5);
 setup();key('ShiftLeft');assert.equal(run("actions.ShiftLeft"),undefined);ticks(12);assert(run('bird.vy')>0);
 h.buttons[3].handlers.pointerdown({pointerId:4,preventDefault(){}});assert(run("held('rise')"));h.buttons[3].handlers.pointercancel({pointerId:4});assert(!run("held('rise')"));
 key('KeyD');h.events.blur();assert.equal(run('state'),'paused');assert.equal(run('keys.size'),0);run('resume();draw()');assert.equal(h.context.balance,0);
 const result=run(`start();for(let tick=0;tick<18000&&state==='playing';tick++){keys.clear();let ty=goal===0?300:825,tx=goal<=1?1940:190;if(Math.abs(tx-bird.x)>8)keys.add(tx>bird.x?'KeyD':'KeyA');const desired=Math.max(-180,Math.min(180,(ty-bird.y)*3));if(bird.vy>desired+5)keys.add('KeyW');else if(bird.vy<desired-5)keys.add('KeyS');step(STEP);}({state,goal,elapsed})`);
 assert.equal(result.state,'won');run('draw();start();bird.x=520;bird.y=40;step(STEP)');assert.equal(run('state'),'dead');run('start()');assert.equal(run('goal'),0);
 assert.equal(run("Object.values(phrases).every(row=>['RU','EN','ZH','ES','PT'].every(k=>typeof row[k]==='string'&&row[k].length>0))"),true);
}
const h=harness();const positions=[];
for(const fps of [30,60,120,144]){h.run('start();bird.x=1900;bird.y=700;syncRender();last=100;keys.add("KeyD");keys.add("KeyW")');for(let i=1;i<=fps/2;i++)h.run(`loop(${100+i*1000/fps})`);positions.push(h.run('({x:bird.x,y:bird.y})'));}
for(const p of positions){assert(Math.abs(p.x-positions[0].x)<2);assert(Math.abs(p.y-positions[0].y)<3)}
h.run('syncRender();bird.x+=10;camera.x+=20');assert.equal(h.run('rendered(.5).x'),h.run('previous.x+5'));
const reduced=harness('EN',true);reduced.setup();reduced.key('KeyW');reduced.ticks(24);assert(reduced.run('wingPower')>0);reduced.run('draw()');
// The live integration reuses a real skin renderer without retaining its Canvas or clock.
const solo=read('src/game/solo.js'),api=solo.slice(solo.indexOf('  window.flyingBirdTrainingArt='),solo.indexOf('  const rc ='));
const ctx={window:{flyingBirdTrainingActive:true},Number,Math};vm.createContext(ctx);
vm.runInContext(`let ctx={original:true},ticks=42;const cfg={skin:1},SKINS=[{name:'classic'},{name:'owned'}];const skinOK=i=>i===1;let seen,fail=false;function birdShapes(sk,wing){seen={sk,wing,ctx,ticks};if(fail)throw Error('skin error');}`,ctx);
vm.runInContext(api,ctx);const dest={save(){},restore(){}};
ctx.window.flyingBirdTrainingArt(dest,3,2);assert.equal(vm.runInContext('seen.sk.name',ctx),'owned');assert.equal(vm.runInContext('ctx.original && ticks===42',ctx),true);
vm.runInContext('fail=true',ctx);assert.throws(()=>ctx.window.flyingBirdTrainingArt(dest,3,2));assert.equal(vm.runInContext('ctx.original && ticks===42',ctx),true);
// Open / close ownership, duplicate launch, forged messages and focus restoration.
const moduleSource=read('src/game/training.js').replace('export function','function').replace('import.meta.url',"'https://game.test/src/game/training.js'");
const listeners={},frames=[],canvas={inert:false};let focus=0,closed=0;
const shell={URL,location:{origin:'https://game.test'},window:{},document:{activeElement:{isConnected:true,focus(){focus++}},getElementById:()=>canvas,querySelector:()=>null,createElement:()=>({style:{},contentWindow:{focus(){}},remove(){this.removed=true},addEventListener(){}}),body:{append:f=>frames.push(f)}}};
shell.window.addEventListener=(n,f)=>listeners[n]=f;shell.window.removeEventListener=n=>delete listeners[n];vm.createContext(shell);vm.runInContext(moduleSource,shell);
shell.closeCallback=()=>closed++;assert.equal(vm.runInContext("openTraining({lang:'RU',onClose:closeCallback})",shell),true);assert.equal(canvas.inert,true);assert.equal(vm.runInContext('openTraining()',shell),false);
listeners.message({source:{},origin:'https://game.test',data:{type:'highfly:close-training'}});assert.equal(closed,0);
listeners.message({source:frames[0].contentWindow,origin:'https://wrong.test',data:{type:'highfly:close-training'}});assert.equal(closed,0);
listeners.message({source:frames[0].contentWindow,origin:'https://game.test',data:{type:'highfly:close-training'}});assert.equal(closed,1);assert.equal(canvas.inert,false);assert.equal(shell.window.flyingBirdTrainingActive,false);assert.equal(focus,1);
shell.window.flyingBirdMpRaceActive=true;assert.equal(vm.runInContext('openTraining()',shell),false);
assert(!/ShiftLeft|ShiftRight|data-action="brake"/.test(html));
console.log('PASS training: 5 locales, full route, continuous controls, wing transitions, touch cancel, pause/restart, 30–144 Hz, interpolation, reduced motion, renderer isolation, menu lifecycle, no save/network writes');
