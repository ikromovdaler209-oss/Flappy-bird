import {userId,refreshProgress,retryPending} from './bridge.js';
let frame=null;
export async function launch({mode='solo',lang='EN',onClose=()=>{}}={}){
 if(frame||window.flyingBirdMpRaceActive||window.flyingBirdTrainingActive)return false;
 const uid=userId();if(mode==='coop'&&!uid)throw Error('auth');
 // Sync when online. A failed refresh does not erase the per-UID local cache.
 refreshProgress().then(()=>retryPending()).catch(()=>{});
 if(userId()!==uid)throw Error('identity');
 const previous=document.activeElement,canvas=document.getElementById('c'),wasInert=canvas.inert;
 const url=new URL('../../../story.html',import.meta.url);url.searchParams.set('mode',mode);url.searchParams.set('lang',lang);
 frame=document.createElement('iframe');const current=frame;frame.src=url.href;frame.title='High Fly — '+({RU:'Тихое небо',EN:'Quiet Sky',ZH:'宁静的天空',ES:'Cielo tranquilo',PT:'Céu tranquilo'}[lang]||'Quiet Sky');
 frame.style.cssText='position:fixed;inset:0;width:100%;height:100%;border:0;background:#101321;z-index:10001';
 window.flyingBirdStoryActive=true;canvas.inert=true;
 const close=()=>{if(frame!==current)return;window.removeEventListener('message',message);current.remove();frame=null;window.flyingBirdStoryActive=false;canvas.inert=wasInert;onClose();previous?.isConnected&&previous.focus({preventScroll:true});};
 const message=e=>{if(e.source===current.contentWindow&&e.origin===location.origin&&e.data?.type==='highfly:close-story')close();};
 window.addEventListener('message',message);document.body.append(frame);frame.addEventListener('load',()=>frame?.contentWindow?.focus(),{once:true});return true;
}
