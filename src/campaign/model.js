/* Campaign catalog and identity-local cache. Chapter 1 is playable; later chapters remain gated. */
(() => {
  'use strict';
  const storyTitles=[{"RU": "Тихое небо", "EN": "Quiet Sky", "ZH": "宁静的天空", "ES": "Cielo tranquilo", "PT": "Céu tranquilo"}, {"RU": "Сад, где время спит", "EN": "The Sleeping Garden", "ZH": "时间沉睡的花园", "ES": "El jardín dormido", "PT": "O jardim adormecido"}, {"RU": "Мираж", "EN": "Mirage", "ZH": "海市蜃楼", "ES": "Espejismo", "PT": "Miragem"}, {"RU": "Земля", "EN": "Earth", "ZH": "大地", "ES": "Tierra", "PT": "Terra"}, {"RU": "Огонь", "EN": "Fire", "ZH": "火焰", "ES": "Fuego", "PT": "Fogo"}, {"RU": "Вода", "EN": "Water", "ZH": "水", "ES": "Agua", "PT": "Água"}, {"RU": "Воздух", "EN": "Air", "ZH": "空气", "ES": "Aire", "PT": "Ar"}, {"RU": "Огни, что не гаснут", "EN": "Lights That Never Fade", "ZH": "不灭的灯火", "ES": "Luces que nunca se apagan", "PT": "Luzes que não se apagam"}, {"RU": "Сердце механизма", "EN": "Heart of the Machine", "ZH": "机械之心", "ES": "El corazón del mecanismo", "PT": "O coração do mecanismo"}, {"RU": "Память леса", "EN": "Memory of the Forest", "ZH": "森林的记忆", "ES": "La memoria del bosque", "PT": "A memória da floresta"}, {"RU": "Путь к Луне", "EN": "Road to the Moon", "ZH": "通往月球", "ES": "Camino a la Luna", "PT": "Caminho para a Lua"}, {"RU": "Свет и тень", "EN": "Light and Shadow", "ZH": "光与影", "ES": "Luz y sombra", "PT": "Luz e sombra"}, {"RU": "Корона сияния", "EN": "Aurora Crown", "ZH": "极光之冠", "ES": "Corona del resplandor", "PT": "Coroa da aurora"}];
  const storyMaps=[["CITY"], ["SAKURA", "FOREST"], ["DESERT"], ["MOUNTAINS", "CRYSTAL"], ["VOLCANO", "VOLCANO_PLUS"], ["OCEAN"], ["CELESTIAL", "TEMPEST"], ["NEON", "CYBERPUNK"], ["CLOCKWORK"], ["MYSTIC"], ["COSMIC", "SHATTERED"], ["ECLIPSE_REALM", "PRISM"], ["NECROPOLIS", "AURORA"]];
  const actTitles=[{"RU": "Пробуждение", "EN": "Awakening", "ZH": "觉醒", "ES": "Despertar", "PT": "Despertar"}, {"RU": "Стихии", "EN": "Elements", "ZH": "元素", "ES": "Elementos", "PT": "Elementos"}, {"RU": "Забытый век", "EN": "Forgotten Age", "ZH": "被遗忘的时代", "ES": "La era olvidada", "PT": "A era esquecida"}, {"RU": "Затмение", "EN": "Eclipse", "ZH": "日蚀", "ES": "Eclipse", "PT": "Eclipse"}];
  const acts = Object.freeze([
    {id:'act-1',number:'I',start:1,count:3},
    {id:'act-2',number:'II',start:4,count:4},
    {id:'act-3',number:'III',start:8,count:3},
    {id:'act-4',number:'IV',start:11,count:3}
  ].map((a,i)=>Object.freeze({...a,title:Object.freeze(actTitles[i])})));
  const chapters = Object.freeze(acts.flatMap(act => Array.from({length:act.count}, (_,i) => Object.freeze({
    id:`chapter-${String(act.start+i).padStart(2,'0')}`, number:act.start+i, act:act.id,
    previous:act.start+i===1?null:`chapter-${String(act.start+i-1).padStart(2,'0')}`,
    finale:i===act.count-1, release:act.start+i===1?'released':'development', mapId:storyMaps[act.start+i-1][0], bossId:act.start+i===1?'storm-shard':null,
    title:Object.freeze(storyTitles[act.start+i-1]),maps:Object.freeze(storyMaps[act.start+i-1]),
    obstacles:Object.freeze([]), quests:Object.freeze([]), difficulty:null,
    rewards:Object.freeze({mapId:act.start+i===1?'CITY':null,coins:act.start+i===1?50:null,repeatCoins:act.start+i===1?15:null,skinId:null,trailId:null,achievementId:null})
  }))));
  const empty = () => ({schema:1,selectedChapter:chapters[0].id,completed:[],claimedActs:[],prologueSeen:false});
  function normalize(raw, catalog=chapters) {
    const result=empty();
    if(!raw || raw.schema!==1)return result;
    result.prologueSeen=raw.prologueSeen===true;
    if(catalog.some(c=>c.id===raw.selectedChapter))result.selectedChapter=raw.selectedChapter;
    // Accept only a contiguous prefix of released chapters; placeholders never unlock rewards.
    const done=new Set(Array.isArray(raw.completed)?raw.completed.filter(x=>typeof x==='string'):[]);
    for(const c of catalog){if(c.release!=='released'||!done.has(c.id))break;result.completed.push(c.id);}
    result.claimedActs=acts.filter(a=>Array.isArray(raw.claimedActs)&&raw.claimedActs.includes(a.id)&&catalog.filter(c=>c.act===a.id).length===a.count&&catalog.filter(c=>c.act===a.id).every(c=>result.completed.includes(c.id))).map(a=>a.id);
    return result;
  }
  function access(chapter,progress,catalog=chapters) {
    const p=normalize(progress,catalog);
    if(p.completed.includes(chapter.id))return 'completed';
    return !chapter.previous||p.completed.includes(chapter.previous)?'available':'locked';
  }
  function canStart(chapter,progress,{landscape=false,mode='solo',uid=null,peer=null,catalog=chapters}={}) {
    if(!chapter||chapter.release!=='released'||!chapter.mapId||!chapter.bossId)return false;
    if(!landscape||!['solo','coop'].includes(mode)||access(chapter,progress,catalog)==='locked')return false;
    if(mode==='coop'&&(!uid||!peer||access(chapter,peer,catalog)==='locked'))return false;
    return true;
  }
  const storageKey=uid=>'highFlyCampaignV1:'+ (uid?'uid:'+encodeURIComponent(uid):'guest');
  function read(storage,uid){try{return normalize(JSON.parse(storage.getItem(storageKey(uid))));}catch{return empty();}}
  function selectChapter(storage,uid,id){const progress=read(storage,uid);if(!chapters.some(c=>c.id===id))return {progress,saved:false};progress.selectedChapter=id;try{storage.setItem(storageKey(uid),JSON.stringify(progress));return {progress,saved:true};}catch{return {progress,saved:false};}}
  window.HighFlyCampaignModel=Object.freeze({acts,chapters,empty,normalize,access,canStart,storageKey,read,selectChapter});
})();
