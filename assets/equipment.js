"use strict";
let accountLevel=100;
let focusVariant='';
function variantOrder(items){
 if(!focusVariant||!items.some(v=>v.id===focusVariant))return items;
 return [...items].sort((a,b)=>Number(b.id===focusVariant)-Number(a.id===focusVariant))
}
function gearRows(r){
 const d=r.details;
 return d.variants?.length?variantOrder(d.variants):[{...d,id:r.id,label:({FADED_LEGACY:'忘却篇',ASTRAL_REIGN:'星辰篇'})[d.source_realm]||''}]
}
function gearText(item,id=item.id,lv=accountLevel){
 const values=window.MORIMENS_VALUES?.[id]||{},args=item.effect_args;
 const t=item.description_zh;
 if(!t)return item.effect||'';
 const explicit=new Set(Array.from(t.matchAll(/\[(?:\w+:)?(\w+)\][%％]/g),m=>m[1]));
 return t.replace(/\[(?:\w+:)?(\w+)\]([%％]?)/g,(_,key,suffix)=>{
  const n=values[key]?.[lv-1]??args[key].value;
  return n+(suffix||args[key].suffix==='%'&&!explicit.has(key)?'%':'')
 }).replace(/([\u4e00-\u9fff]) +([\u4e00-\u9fff])/g,'$1$2').replace(/[ \t]+([。！？，、])/g,'$1').replace(/％/g,'%').replace(/ +/g,' ').trim()
}
function gearEnglish(item){
 const values=window.MORIMENS_VALUES?.[item.id]||{};
 const text=item.description_en.split('Scaling guide:')[0].trim();
 const args=Object.fromEntries(Object.entries(item.effect_args).map(([key,a])=>{
  const v=values[key]?.[accountLevel-1]??a.value;
  const n=a.suffix==='%'&&!text.includes(key+']%')?v+'%':v;
  return [key,{kind:'fixed',value:n}]
 }));
 return resolveEn(text,args)
}
function gearList(r){
 return gearRows(r).map(item=>`<article class="gear-entry" data-variant="${item.id}" ${focusVariant===item.id?'aria-current="true"':''}>${item.label&&item.label!==r.role?`<h4>${esc(item.label)}</h4>`:''}<div class="effect">${rich(gearText(item))}</div><details class="lore"><summary>英文对照</summary><p>${esc(gearEnglish(item))}</p></details></article>`).join('')
}
function gearPanel(r){
 const rows=gearRows(r),scales=rows.some(it=>it.effect_levels);
 const owner=linked(r,'character');
 const bar=scales?`<div class="gear-controls"><label for="gear-level">守密人等级 <b id="gear-value">Lv.${accountLevel}</b></label><div class="range-row"><button data-op="account" data-value="-1" aria-label="等级降低" ${accountLevel===1?'disabled':''}>${icon('minus',16)}</button><input id="gear-level" type="range" min="1" max="100" value="${accountLevel}"><button data-op="account" data-value="1" aria-label="等级提高" ${accountLevel===100?'disabled':''}>${icon('plus',16)}</button></div></div>`:'';
 const conditions=rows.some(it=>Object.keys(window.MORIMENS_VALUES?.[it.id]||{}).length);
 const note=conditions?'<p class="hint">基础效果 · 额外界域精通 0 · 收集加成 0%</p>':'';
 return subHead(types[r.type]+'效果'+(rows.length>1?' · '+rows.length:''))+bar+note+
 `<div id="gear-effects" class="set-grid">${gearList(r)}</div>`+
 (owner.length?subHead('关联唤醒体')+`<div class="deck">${owner.map(tiny).join('')}</div>`:'')
}
function updateGear(value){
 accountLevel=Math.max(1,Math.min(100,value));
 const input=$('#gear-level');if(!input)return;
 input.value=accountLevel;
 $('#gear-value').textContent='Lv.'+accountLevel;
 $('[data-op=account][data-value="-1"]').disabled=accountLevel===1;
 $('[data-op=account][data-value="1"]').disabled=accountLevel===100;
 const articles=$$('#gear-effects article');
 for(const [i,item] of gearRows(active).entries()){
  $('.effect',articles[i]).innerHTML=rich(gearText(item));
  $('.lore p',articles[i]).textContent=gearEnglish(item)
 }
}
function gearCopy(r){
 const rows=gearRows(r);
 return [r.name+' · '+types[r.type],rows.some(item=>item.effect_levels)?'守密人 Lv.'+accountLevel+' · 额外界域精通 0 · 收集加成 0%':'',
 ...rows.map(item=>(item.label?'【'+item.label+'】':'')+gearText(item)),r.sources[0].url].filter(Boolean).join('\n')
}
