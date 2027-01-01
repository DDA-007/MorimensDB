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
const relicSets=[...new Map(records.filter(r=>r.type==='relic').flatMap(r=>r.details.sets||[]).map(g=>[g.id,g])).values()].sort((a,b)=>a.sort_order-b.sort_order);
function relicGroupName(v){
 return v.group_zh&&![v.category_zh,v.tier_zh].includes(v.group_zh)?v.group_zh:''
}
function relicLabel(v){
 return [v.label,relicGroupName(v)].filter(Boolean).join(' · ')
}
function setBonusRows(group){
 return group.bonuses.map(b=>`<div class="set-bonus"><b>${b.pieces} 件</b><span data-bonus-id="${b.id}">${esc(gearText(b))}</span></div>`).join('')
}
function setSummary(group,action=''){
 const scales=group.bonuses.some(b=>b.effect_levels);
 return `<div class="set-title">${icon('relic',20)}<h4>${esc(group.name)}套装</h4>${scales?`<small class="set-level">Lv.${accountLevel}</small>`:''}${action}</div>${setBonusRows(group)}`
}
function showRelicSets(){
 const cards=relicSets.map(group=>{
  const action=`<button class="quiet" data-select-set="${esc(group.name)}">查看造物 ${icon('right',15)}</button>`;
  return `<section class="set-panel">${setSummary(group,action)}</section>`
 });
 popup('星辰篇 · 造物套装',`<div class="set-catalog">${cards.join('')}</div>`,'wide set-atlas')
}
function setPanel(group,current,version){
 const items=group.member_ids.map(id=>{
  const record=lookup(id),members=record.details.variants.filter(v=>v.set_id===group.id);
  const target=members.find(v=>v.tier===version.tier)||members[0];
  const name=target.name_zh||record.name;
  const caption=esc(name).replace(/\+$/,'<sup>+</sup>');
  const content=`<img alt="" loading="lazy" ${imageAttrs(record.image.path)}><span>${caption}</span>${target.tier_zh==='诅咒'?'<small>诅咒</small>':''}`;
  return id===current.id?`<span aria-current="page">${content}</span>`:`<a href="${route(record)}/${target.id}">${content}</a>`
 });
 return `<section class="set-panel" aria-label="${esc(group.name)}套装">${setSummary(group,`<small>${esc(group.category_zh)}</small>`)}<div class="set-members" aria-label="同套造物">${items.join('')}</div></section>`
}
function variantLabel(v){
 return v.label.split(' · ').map(s=>libLabel('tier',s)).join(' · ')
}
function relicChoices(r,selected){
 if(r.type!=='relic'||r.details.variants.length<2)return '';
 const groups=new Map();
 for(const item of r.details.variants){
  const parts=variantLabel(item).split(' · ');
  const chapter=parts.length>1?parts.shift():item.category_zh;
  if(!groups.has(chapter))groups.set(chapter,[]);
  groups.get(chapter).push({item,label:parts.join(' · ')})
 }
 const sections=[...groups].map(([chapter,items])=>{
  const options=items.map(({item,label})=>{
   const current=item.id===selected.id;
   return `<a href="${route(r)}/${item.id}" data-relic-version="${item.id}" data-tone="${esc(item.tier_zh)}" aria-label="${esc(variantLabel(item))}" ${current?'aria-current="true"':''}>${esc(label)}</a>`
  }).join('');
  return `<div class="relic-choice-group"><span>${esc(chapter)}</span>${options}</div>`
 });
 return `<nav class="relic-choices" aria-label="切换造物版本">${sections.join('')}</nav>`
}
function otherRelicEffects(r,others){
 if(r.type!=='relic'||!others.length)return '';
 const rows=others.map(item=>`<a href="${route(r)}/${item.id}" data-relic-version="${item.id}" data-tone="${esc(item.tier_zh)}">
  <b>${esc(variantLabel(item))}${icon('right',14)}</b><span>${esc(gearText(item))}</span></a>`);
 return `<details class="relic-compare"><summary>对照其他版本<span>${others.length}</span>${icon('down',14)}</summary>${rows.join('')}</details>`
}
function relicPaths(item){
 const rows=[];
 for(const src of item.event_sources||[]){
  const path=src.steps.join(' → ');
  const gate=[src.visible_when,src.condition].filter(Boolean).join(' · ');
  rows.push(`<a href="${esc(src.page.slice(10))}" class="event-source">${icon('map',17)}<span><b>${esc(src.name)}</b>${esc(path)}${gate?' <small>'+esc(gate)+'</small>':''}</span>${icon('right',16)}</a>`)
 }
 for(const rel of [...(item.relic_sources||[]),...(item.grants||[])]){
  const label=item.grants?'第 '+rel.turn+' 回合获得':'第 '+rel.turn+' 回合由此造物授予';
  rows.push(`<a href="#${rel.id.replace(':','/')}/${rel.variant_id}" class="relic-source">${icon('all',17)}<span><b>${esc(rel.name)}</b>${label}</span>${icon('right',16)}</a>`)
 }
 return rows.length?`<section class="gear-paths"><h4>${item.grants?'回合奖励':'获取途径'}</h4>${rows.join('')}</section>`:''
}
function gearEffect(r,item){
 const value=gearText(item);
 return r.details.references?referenceText(r.details,value):rich(value)
}
function gearList(r){
 const [item,...others]=gearRows(r);
 const group=item.set_id&&r.details.sets.find(s=>s.id===item.set_id);
 const label=r.type==='relic'?relicLabel(item):item.label;
 const modes=(item.acquisition_modes||[]).map(name=>`<a href="#relic?obtain=${encodeURIComponent(name)}">${esc(name)}</a>`);
 const from=modes.length?`<div class="gear-origin"><span>来源</span>${modes.join('')}</div>`:'';
 const title=label&&label!==r.role?`<header><h4>${esc(label)}</h4></header>`:'';
 const panel=group?setPanel(group,r,item):'';
 return `<article class="gear-entry" data-variant="${item.id}" ${r.type==='relic'?'aria-current="true"':''}>
  ${title}<div class="effect">${gearEffect(r,item)}</div>${from}
  <details class="lore"><summary>英文对照</summary><p>${esc(gearEnglish(item))}</p></details>
  ${r.type==='relic'?itemStory(item,'造物故事'):''}
  ${item.stage_count?`<a class="field-link gear-map" href="#map/find?relic=${item.game_id}">${icon('map',16)}作为初始造物的 ${num(item.stage_count)} 关${icon('right',15)}</a>`:''}
  ${relicPaths(item)}${otherRelicEffects(r,others)}</article>${panel}`
}
function gearScales(r){
 return gearRows(r).some(it=>it.effect_levels)||r.details.sets?.some(group=>group.bonuses.some(b=>b.effect_levels))
}
function gearPanel(r){
 const rows=gearRows(r),scales=gearScales(r);
 const owner=linked(r,'character');
 const bar=scales?`<div class="gear-controls"><label for="gear-level">守密人等级 <b id="gear-value">Lv.${accountLevel}</b></label><div class="range-row"><button data-op="account" data-value="-1" aria-label="等级降低" ${accountLevel===1?'disabled':''}>${icon('minus',16)}</button><input id="gear-level" type="range" min="1" max="100" value="${accountLevel}"><button data-op="account" data-value="1" aria-label="等级提高" ${accountLevel===100?'disabled':''}>${icon('plus',16)}</button></div></div>`:'';
 const conditions=rows.some(it=>Object.keys(window.MORIMENS_VALUES?.[it.id]||{}).length);
 const note=conditions?'<p class="hint">基础效果 · 额外界域精通 0 · 收集加成 0%</p>':'';
 return subHead(types[r.type]+'效果')+relicChoices(r,rows[0])+bar+note+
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
 const [selected,...others]=gearRows(active);
 const group=selected.set_id&&active.details.sets.find(s=>s.id===selected.set_id);
 if(group){
  for(const b of group.bonuses)$('[data-bonus-id="'+b.id+'"]').textContent=gearText(b);
  const badge=$('#gear-effects .set-level');
  if(badge)badge.textContent='Lv.'+accountLevel
 }
 const article=$('#gear-effects .gear-entry');
 $('.effect',article).innerHTML=gearEffect(active,selected);
 $('.lore p',article).textContent=gearEnglish(selected);
 for(const item of others)$('[data-relic-version="'+item.id+'"] span',article).textContent=gearText(item)
}
function relicExport(r){
 const item=gearRows(r)[0];
 const group=item.set_id&&r.details.sets.find(s=>s.id===item.set_id);
 const selection={variant_id:item.id,name:relicName(r,item),label:variantLabel(item),
  page:'index.html'+route(r)+'/'+item.id,account_level:accountLevel,effect:gearText(item),
  acquisition_modes:item.acquisition_modes||[],set_id:group?.id||null,
  set_bonuses:group?group.bonuses.map(b=>({pieces:b.pieces,effect:gearText(b)})):[]};
 for(const key of ['event_sources','relic_sources','grants'])if(item[key])selection[key]=item[key];
 return {...r,selection}
}
function gearCopy(r){
 const rows=gearRows(r);
 const name=r.type==='relic'?relicName(r,rows[0]):r.name;
 const sets=(r.details.sets||[]).flatMap(s=>[s.category_zh+' · '+s.name+'套装',
  ...s.bonuses.map(b=>b.pieces+' 件　'+gearText(b)),'同套造物　'+s.member_ids.map(id=>lookup(id).name).join('、')]);
 return [name+' · '+types[r.type],gearScales(r)?'守密人 Lv.'+accountLevel+' · 额外界域精通 0 · 收集加成 0%':'',
 ...rows.map(item=>{
  const label=r.type==='relic'?relicLabel(item):item.label;
  return (label?'【'+label+'】':'')+(item.upgraded_from?item.name_zh+'　':'')+gearText(item)+
   (item.event_sources||[]).map(src=>'\n'+[src.name,...src.steps].join(' → ')).join('')+
   (item.relic_sources||[]).map(src=>'\n'+src.name+' · 第 '+src.turn+' 回合获得').join('')+
   (item.grants||[]).map(src=>'\n第 '+src.turn+' 回合获得 '+src.name).join('')
 }),...sets,r.sources[0].url].filter(Boolean).join('\n')
}
