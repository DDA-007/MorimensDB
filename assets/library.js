"use strict";
// Keep every selected property on the same version of an item.
const libraryGroups={
 relic:[['source','所属分类',['星辰篇','忘却篇','维度影像','活动','时灵摆','唤醒体专属','其他']],['group','造物类型'],['tier','造物品质',['金','银','诅咒','受祝','负罪','特殊','初始','强化','专属','灵摆']],['quality','稀有度',['SSR','SR','N']],['origin','角色界域']],
 posse:[['group','钥令类型'],['origin','所属界域',['混沌','深海','血肉','超维','忘却篇','其他']],['owner','归属角色']],
 covenant:[['stat','主属性'],['obtain','获取途径']],
 orison:[['tier','刻印品质',['普通','高级','特殊','诅咒']]],
 enemy:[['grade','怪物阶层',['主宰','精英','眷族','空壳']],['origin','所属界域'],['species','怪物类型']],
 glossary:[['topic','词条类别']],
 pvp_kit:[['position','对弈定位',['守护','斗争','祝福','凶星','灵智']],['origin','角色界域']],
 mode:[['play','对局类型']]
};
const libraryIcons={
 relic:'<path d="m4 8 4-5h8l4 5-8 13L4 8Zm0 0h16M8 3l2 5 2 13 2-13 2-5"/>',
 posse:'<circle cx="8" cy="8" r="5"/><circle cx="8" cy="8" r="1"/><path d="m12 12 9 9m-6-6 3-3m0 6 3-3"/>',
 covenant:'<path d="m12 2 8 5v10l-8 5-8-5V7l8-5ZM4 7l8 5 8-5M12 12v10"/><circle cx="12" cy="7" r="1.5"/>',
 orison:'<path d="M12 2 4 7v10l8 5 8-5V7l-8-5ZM8 16l8-8m-8 0 8 8m-4-11v14"/>',
 glossary:'<circle cx="12" cy="12" r="8.7"/><path d="m16 8-2.5 5.5L8 16l2.5-5.5L16 8ZM12 1v3m0 16v3M1 12h3m16 0h3"/>',
 pvp_kit:'<path d="M4 4h4l11 13-2 2L4 8V4Zm11 16 5-5m-2 3 3 3M16 4h4v4l-4 4m-5-1 5-7M8 13l-4 4 3 3 5-5m-9 0 6 6m-3-3-3 3"/>',
 enemy:'<path d="M4 14 2 4l6 4 4-2 4 2 6-4-2 10-3 5-5 3-5-3-3-5Zm3-2 3 2m7-2-3 2m-4 4 2-1 2 1"/>',
 mode:'<path d="M5 22V3m0 1c6-5 8 5 15 0v10c-7 5-10-5-15 0"/>',
 bless:'<path d="M12 3v18M3 12h18M8 8 4 4m12 4 4-4M8 16l-4 4m12-4 4 4"/><circle cx="12" cy="12" r="5"/>',
 fate:'<path d="m12 2 2 7 7 3-7 2-2 8-2-8-7-2 7-3 2-7ZM3 4l3 3m12 10 3 3M3 20l3-3M18 7l3-3"/>',
 mind:'<path d="M2 12Q12-4 22 12 12 28 2 12ZM12 1v3m0 16v3"/><circle cx="12" cy="12" r="4"/>'
};
Object.assign(icons,libraryIcons);
const positionIcon={'守护':'shield','斗争':'attack','祝福':'bless','凶星':'fate','灵智':'mind'};
function subjectIcon(r){
 return positionIcon[r.role]||({'属性':'heart','战斗词条':'mind','专属机制':'fate','战斗机制':'attack','卡牌机制':'list'})[r.role]||r.type
}
function libraryVersions(r){
 const d=r.details;
 switch(r.type){
 case 'relic':return d.variants.map(v=>({source:v.category_zh,group:v.group_zh,tier:v.tier_zh,quality:v.rarity,origin:d.realm_label,variant:v}));
 case 'posse':return (d.owner?.length?d.owner:['']).map(owner=>({group:d.classification_zh,origin:d.realm_label,owner}));
 case 'covenant':return [{stat:r.role,obtain:d.acquisition_group}];
 case 'orison':return d.variants.map(v=>({tier:v.tier,variant:v}));
 case 'glossary':return [{topic:r.role}];
 case 'enemy':return [{grade:d['阶层'],origin:baseRealm(r),species:d['怪物类型']}];
 case 'pvp_kit':return [{position:r.role,origin:baseRealm(r)}];
 case 'mode':return [{play:r.mode_scope==='pvp'?'玩家对战':'探索与挑战'}];
 default:return [{}]
 }
}
const versions=new Map(records.map(r=>[r.id,libraryVersions(r)]));
function selectedVersion(r,values={}){
 const fields=Object.entries(values).filter(([,s])=>s);
 return versions.get(r.id).find(row=>fields.every(([k,v])=>row[k]===v))
}
function libraryBar(v){
 const groups=libraryGroups[v.category];
 if(!groups)return '';
 const pool=records.filter(r=>r.type===v.category);
 const opts=groups.map(([k,title,order],idx)=>{
  const other=Object.fromEntries(Object.entries(v.parts).filter(([a])=>a!==k&&idx!==0));
  const available=pool.flatMap(r=>versions.get(r.id)).filter(row=>Object.entries(other).every(([key,val])=>!val||row[key]===val));
  const values=[...new Set(available.map(row=>row[k]).filter(Boolean))];
  if(!values.length||idx&&values.length===1&&!v.parts[k])return '';
  if(k==='group'&&v.category==='relic')order=relicSets.map(g=>g.name);
  const priority=x=>order?.includes(x)?order.indexOf(x):100;
  values.sort((a,b)=>priority(a)-priority(b)||(k==='owner'?a.localeCompare(b,'zh-CN'):0));
  if(idx)return choice('lib-'+k,title,[['',title],...values],v.parts[k]||'');
  return `<div class="library-primary" role="group" aria-label="${title}">${['',...values].map(s=>{
   const n=pool.filter(r=>!s||versions.get(r.id).some(z=>z[k]===s)).length;
   return `<button data-part="${k}" data-val="${esc(s)}" aria-pressed="${(v.parts[k]||'')===s}">${positionIcon[s]?icon(positionIcon[s],15):''}${esc(s||'不限')}<small>${n}</small></button>`
  }).join('')}</div>`
 });
 const relic=v.category==='relic';
 const show=relic&&(!v.parts.source||v.parts.source==='星辰篇');
 const group=show&&relicSets.find(g=>g.name===v.parts.group&&
  (v.parts.source||!pool.some(r=>versions.get(r.id).some(row=>row.group===g.name&&!row.variant.set_id))));
 const setsBtn=show?`<button class="btn sets-btn" data-action="show-sets" aria-haspopup="dialog">${icon('relic',16)}套装一览</button>`:'';
 const summary=group?`<div class="set-panel set-selected">${setSummary(group)}</div>`:'';
 return `<section class="library-bar" aria-label="${types[v.category]}分类">${opts[0]}<div class="library-options">${setsBtn}${opts.slice(1).join('')}${Object.values(v.parts).some(Boolean)?`<button class="quiet" data-action="reset-parts">${icon('reset',15)}重置分类</button>`:''}</div>${summary}</section>`
}
function libraryRow(r){
 const d=r.details,v=browses[screen],pvp=r.type==='pvp_kit';
 const chosen=screen==='book'&&Object.values(v.parts).some(Boolean);
 const spec=selectedVersion(r,chosen?v.parts:{}),version=spec?.variant;
 const art=(r.type==='orison'&&chosen&&version?.image)||d.portrait||r.image?.path;
 let label=r.role||types[r.type],text=r.summary||d.description_en||'';
 if(r.type==='posse')label=[d.classification_zh,d.realm_label].join(' · ');
 if(r.type==='relic')label=chosen?[relicLabel(version),version.rarity].filter(Boolean).join(' · '):[...d.categories_zh,...(d.sets||[]).map(s=>s.name+'套装')].join(' · ');
 if(r.type==='orison')label=chosen?version.tier:d.variants.map(t=>t.tier).join(' · ');
 if(r.type==='enemy')label=[d['阶层'],d['怪物类型']].filter(Boolean).join(' · ');
 if(r.type==='mode')label=spec.play;
 if(chosen&&version)text=version.effect;
 const name=pvp?lookup(d.character_id).name:chosen&&version?.name_zh||r.name;
 const meta=pvp?`<span class="kit-role">${icon(subjectIcon(r),15)}${esc(r.role)}</span><span class="kit-hp">${icon('heart',14)}${num(d.traphase_hp)}</span>`:esc(label);
 return `<article class="row-card library-card ${r.type}" ${pvp?'data-position="'+r.role+'"':''}><a href="${route(r)+(chosen&&version?'/'+version.id:'')}" aria-label="查看${esc(name)}"><div class="row-art">${art?`<img loading="lazy" alt="" ${imageAttrs(art)}>`:icon(subjectIcon(r),30)}</div>
 <div class="row-title"><h3>${esc(name)}</h3><small>${meta}</small></div><div class="row-label">${esc(pvp?r.realm:d.name_en||types[r.type])}</div>
 <p>${esc(text)}</p>${icon('right',18)}</a>${starBtn(r)}</article>`
}
