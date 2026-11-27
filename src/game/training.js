// Local practice only: no account writes, rewards, chapter unlocks or network play.
let active = null;
export function openTraining({lang='EN', onClose=()=>{}}={}) {
  if (active || window.flyingBirdMpRaceActive || window.flyingBirdCampaignActive ||
      document.querySelector('[role="dialog"]:not([hidden])')) return false;
  const previous=document.activeElement, canvas=document.getElementById('c'), wasInert=canvas.inert;
  const names={EN:'Flight training',RU:'Тренировка полёта',ZH:'飞行训练',ES:'Entrenamiento de vuelo',PT:'Treino de voo'};
  const frame=document.createElement('iframe');
  const url=new URL('../../training.html',import.meta.url);url.searchParams.set('lang',lang);
  frame.src=url.href;frame.title=names[lang]||names.EN;
  frame.style.cssText='position:fixed;inset:0;width:100%;height:100%;border:0;z-index:10000;background:#101821';
  const close=()=>{
    if(active!==frame)return;
    window.removeEventListener('message',receive);frame.remove();active=null;
    window.flyingBirdTrainingActive=false;canvas.inert=wasInert;onClose();
    if(previous?.isConnected)previous.focus({preventScroll:true});
  };
  const receive=e=>{if(e.source===frame.contentWindow&&e.origin===location.origin&&e.data?.type==='highfly:close-training')close();};
  active=frame;window.flyingBirdTrainingActive=true;canvas.inert=true;
  window.addEventListener('message',receive);document.body.append(frame);
  frame.addEventListener('load',()=>frame.contentWindow?.focus(),{once:true});
  return true;
}
