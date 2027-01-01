"use strict";

// Labels are scoped to an effect. For example, 深海 can refer to a realm or a relic set.
const referenceTargets=new Map(),referencePatterns=new WeakMap();
for(const owner of records){
 const d=owner.details,p=d.pve_profile;
 if(p){
  for(const group of pveSections){
   for(const q of p[group]||[])referenceTargets.set(q.id,{owner,q,group});
  }
  for(const shape of d.forms?.alternatives||[]){
   for(const g of [...shape.skillGroups,...shape.upgradeGroups]){
    for(const q of g.entries)referenceTargets.set(q.id,{owner,q,group:'forms',section:g.title_zh});
   }
  }
 }
 if(owner.type==='wheel'){
  for(const q of d.derived_cards||[])referenceTargets.set(q.id,{owner,q,group:'wheel_card'});
  if(d.event_name)referenceTargets.set('wheel_event:'+owner.id.split(':')[1],{owner,group:'wheel_event'});
 }
}
for(const set of relicSets)referenceTargets.set(set.id,{group:'relic_set',set});

const statReferences=new Map(records.filter(r=>r.type==='glossary').map(r=>[r.name,r.id]));
function costText(unit){
 const id=statReferences.get(unit);
 return id?referenceButton(id,unit,undefined,'cost-link'):esc(unit)
}
function bonusReference(bonus){
 const name=statLabel(bonus.substat),id=statReferences.get(name);
 return (id?referenceButton(id,name):esc(name))+' × '+esc(bonus.multiplier)
}
function statLabel(key){
 return ({AliemusRegen:'狂气回充等级',KeyflareRegen:'银钥充能等级'})[key]||bonusLabel[key]||'属性'
}
function referenceButton(id,label,tier,cls='term'){
 const r=lookup(id),target=referenceTargets.get(id);
 if(!r&&!target)return esc(label);
 const isTerm=r?.type==='glossary',name=r?.name||target?.q?.name||target?.q?.name_zh||target?.set?.name||label;
 const kind=isTerm?'term-rule':r?.type==='character'?'term-person':'term-card';
 const title=isTerm&&!r.details.rank_effects?r.summary.slice(0,160):'查看'+name+(target?.set?'套装效果':'详情');
 const attrs=(isTerm?' data-term="'+esc(id)+'"':'')+(Number.isInteger(tier)?' data-tier="'+tier+'"':'');
 return `<button type="button" class="${cls} ${kind}" data-reference="${esc(id)}"${attrs} aria-haspopup="dialog" title="${esc(title)}">${esc(label)}</button>`
}
function referenceText(scope,content,tier){
 const text=String(content??''),refs=scope?.references;
 if(!refs)return esc(text).replace(/([+−-]?\d+(?:\.\d+)?[%％×]?)/g,'<em>$1</em>');
 let re=referencePatterns.get(refs);
 if(!re){
  const labels=Object.keys(refs).sort((a,b)=>b.length-a.length).map(s=>s.replace(/[.*+?^$(){}|[\]\\]/g,'\\$&'));
  re=new RegExp('('+[...labels,'[+−-]?\\d+(?:\\.\\d+)?[%％×]?'].join('|')+')','g');
  referencePatterns.set(refs,re);
 }
 let html='',pos=0;
 for(const match of text.matchAll(re)){
  const key=match[0],i=match.index,id=refs[key],after=text.slice(i+key.length),before=text.slice(0,i);
  const gap=text.slice(pos,i);pos=i+key.length;
  const hasQuotes=id&&gap.endsWith('「')&&after.startsWith('」');
  html+=esc(hasQuotes?gap.slice(0,-1):gap);
  if(!id){html+='<em>'+esc(key)+'</em>';continue}
  // Spending a resource and the Exhaust keyword use the same verb.
  if((key==='消耗'&&(/(?:铭文|算力|每|额外|被)$/.test(before)||/^(?:\s*[\d+−-]|本|手|全部|所有|一|当前|层数|自身|该|任意|等同|此(?!卡)|狂气|点|银钥)/.test(after)))||
     (key==='保留'&&/^(?:力量|状态|全部|造物|当前|其余|数量|比例|费用|星阶)/.test(after))||
     (key==='攻击'&&/^(?:敌人|目标|时|后|前|造成|次数)/.test(after))||
     (key==='强化'&&!/(?:层|「)$/.test(before)&&!/^(?:层数|效果)/.test(after))){
   html+=(hasQuotes?'「':'')+esc(key);continue
  }
  const quoted=key.startsWith('「')&&key.endsWith('」');
  const body=quoted?key.slice(1,-1):key;
  const marked=quoted||hasQuotes;
  if(hasQuotes)pos++;
  const suffix=/^[，。！？、；：]/.test(text.slice(pos))?text[pos++]:'';
  const button=(marked?'「':'')+referenceButton(id,body,tier)+(marked?'」':'')+suffix;
  html+=(marked||suffix)&&(body.length<=7||scope.card_image_kind==='none'&&body.length<=10)?'<span class="term-unit">'+button+'</span>':button;
 }
 return html+esc(text.slice(pos))
}
function keywordChips(q,tier){
 return (q.keywords||[]).map(w=>{
  const label=typeof w==='string'?w:w.label,text=label+(w.value!=null?' '+w.value:'');
  const id=q.references?.[label]||statReferences.get(label);
  return id?referenceButton(id,text,tier,'keyword'):`<span class="keyword">${esc(text)}</span>`
 }).join('')
}
const wheelCardRoute=(r,q)=>route(r)+'/card-'+q.game_ids[0];
function wheelCards(r,tier){
 const cards=r.details.derived_cards;
 if(!cards?.length)return '';
 const selected=Math.min(3,tier);
 const items=cards.map((q,i)=>{
  const title=esc(q.name),attrs=`data-reference="${q.id}" data-tier="${selected}" aria-haspopup="dialog"`;
  return `<article class="wheel-card" id="card-${q.game_ids[0]}" tabindex="-1">
   <div class="wc-heading">
    <button class="wc-art" ${attrs} aria-label="放大${title}牌面"><img width="406" height="614" alt="${title}牌面" ${imageAttrs(q.card_image)}>${icon('zoom',13)}</button>
    <div class="wc-label"><div class="wc-number">${cards.length>1?`<span>${String(i+1).padStart(2,'0')}</span>`:''}<span class="wc-cost"><b>${q.cost}</b> ${costText(q.cost_unit)}</span></div>
    <h4><button ${attrs}>${title}${icon('right',15)}</button></h4></div>
   </div>
   <p class="effect">${referenceText(q,q.effects[selected],selected)}</p>
   <div class="kw-chips">${keywordChips(q,selected)}</div>
  </article>`
 }).join('');
 return `<section class="wheel-cards" aria-label="命轮衍生牌">${subHead('衍生牌',`<span class="wc-tier">E${selected}</span>`)}
 <div class="wc-grid wc-count-${cards.length}">${items}</div></section>`
}
function wheelCardText(r,tier){
 return (r.details.derived_cards||[]).map(q=>{
  const keys=q.keywords.map(t=>t.label+(t.value==null?'':' '+t.value)).join('、');
  return `「${q.name}」 · ${q.cost} ${q.cost_unit}${keys?' · '+keys:''}\n${q.effects[tier]}`
 })
}
function wheelRanks(d,l){
 const a=d.enhancement,changes=d.derived_cards?.filter(q=>new Set(q.effects).size>1);
 return a.levels.slice(0,4).map(z=>{
  const tier=z.enhance,change=a.derived_growth?.[tier];
  const label=changes?.length===1?referenceButton(changes[0].id,changes[0].name,tier)+'　':'';
  const effect=change?label+referenceText(d,change,tier):referenceText(d,z.effect,tier);
  return `<div class="rank-row" data-selected="${tier===l.effect_rank}">
   <button class="rank-choice" data-op="rank" data-value="${tier}" aria-label="切换到 E${tier}" aria-pressed="${tier===l.effect_rank}"><b>E${tier}</b></button>
   <div class="rank-effect">${effect}</div></div>`
 }).join('')
}
function compareWheelCards(r){
 const tier=wheelLevel(r).effect_rank;
 return r.details.derived_cards.map(q=>`<div class="kw-condition"><strong>${referenceButton(q.id,q.name,tier)}<br>${q.cost} 算力</strong><div class="effect">${referenceText(q,q.effects[tier],tier)}</div></div>`).join('')
}
function readWheelRank(r,part,step){
 const id=Number(/^card-(\d+)$/.exec(part)?.[1]);
 const q=r.details.derived_cards?.find(card=>card.game_ids.includes(id));
 if(!q)return;
 const supplied=Number(/^e-(\d+)$/.exec(step)?.[1]);
 if(supplied>=0&&supplied<=15)rank=supplied;
 else if(q.game_ids.indexOf(id)>0)rank=q.game_ids.indexOf(id)
}
function syncWheelRank(r){
 const current=location.hash.split('/');
 const card=r.details.derived_cards?.find(q=>q.game_ids.some(id=>'card-'+id===current[2]));
 if(card){
  history.replaceState(null,'',wheelCardRoute(r,card)+'/e-'+rank);
  routeKey=location.hash
 }
}
function wheelRouteFocus(r,part){
 const id=Number(/^card-(\d+)$/.exec(part)?.[1]);
 const q=r.details.derived_cards?.find(q=>q.game_ids.includes(id));
 if(!q)return;
 const el=document.getElementById('card-'+q.game_ids[0]);
 if(!el)return;
 el.classList.add('wc-found');
 el.focus({preventScroll:true});
 el.scrollIntoView({block:'center'});
}
function conditionRows(q,tier){
 if(q.modifiers?.length)return modifierRows(q,true);
 return (q.conditions||[]).map(row=>`<div class="kw-condition"><strong>${referenceText(q,row.condition,tier)}</strong><div class="effect">${referenceText(q,row.effect,tier)}</div></div>`).join('')
}
function keywordDefinitions(scope,tier,entries){
 const name=scope.name||scope.name_zh,d=scope.details||scope,at=Math.min(3,tier??0);
 const txt=d.rank_effects?.[at]||scope.summary;
 const img=d.card_image?`<img class="kw-portrait" width="406" height="614" alt="${esc(name)}牌面" ${imageAttrs(d.card_image)}>`:'';
 const cost=d.cost!=null?`<span class="wc-cost"><b>${d.cost}</b> ${costText(d.cost_unit)}</span>`:'';
 const chips=keywordChips(d,tier);
 const compare=d.rank_effects?keywordLevels(d,d.rank_effects,at,true):'';
 const extra=conditionRows(d,tier);
 return `<div class="kw-summary">${img}<div>${cost}<p class="reading effect">${referenceText(d,txt,tier)}</p>${chips?'<div class="kw-chips">'+chips+'</div>':''}</div></div>${extra}${compare}${entries||''}`
}
function keywordLevels(q,lines,current,wheel){
 const unique=new Set(lines);
 if(unique.size<2)return '';
 return `<div class="kw-levels">${lines.map((text,i)=>`<div ${i===current?'aria-current="true"':''}><b>${wheel?'E'+i:'Lv.'+(i+1)}</b><div class="effect">${referenceText(q,text,wheel?i:undefined)}</div></div>`).join('')}</div>`
}
function glossaryPanel(r){
 const links=r.related_ids.map(lookup).filter(Boolean);
 return subHead(r.role)+keywordDefinitions(r,0)+(links.length?subHead('关联档案')+`<div class="deck">${links.map(tiny).join('')}</div>`:'')
}
function referenceLink(href,label){
 return `<a class="kw-source" href="${esc(href)}">${esc(label)}${icon('right',15)}</a>`
}
function referenceCardView(target,tier,variation=derivedVariation){
 const {owner,group}=target,wheel=group==='wheel_card';
 const q=cardVersion(target.q,variation);
 const name=q.name||q.name_zh;
 const at=wheel?Math.min(3,tier??0):q.max_level?talentLevel(q)-1:Math.min(q.effects.length,level)-1;
 const multi=new Set(q.effects).size>1;
 const derived=group==='derived_cards'||group==='derived_effects';
 const page=wheel?wheelCardRoute(owner,q)+'/e-'+at:route(owner)+(group==='forms'?'/theophany':/talents|enlightens|deepening_skills/.test(group)?'/talents':derived?'/skills/'+(q.game_skill_id||q.game_state_id||q.id):'/skills');
 const subtitle=wheel?'命轮衍生牌 · E'+at:target.section||q.potency_label||q.slot_label||(group==='talents'?'天赋':'衍生卡');
 const chips=keywordChips(q,tier);
 const art=q.card_image?`<img class="kw-portrait" width="406" height="614" alt="${esc(name)}牌面" ${imageAttrs(q.card_image)}>`:'';
 const condition=q.form_effects?`<div class="kw-forms">${q.form_effects.map(f=>`<details ${f.key===(form?'theophany':'godking')?'open':''}><summary>${esc(f.name)}</summary>${f.sections.map(s=>`<h4>${esc(s.title)}</h4><div class="effect">${referenceText(q,s.effect)}</div>`).join('')}</details>`).join('')}</div>`:'';
 const text=q.form_effects?condition:`<p class="reading effect">${referenceText(q,q.effects[at],tier)}</p>`;
 const cost=q.cost==null?'':`<span class="wc-cost"><b>${esc(q.cost)}</b> ${costText(q.cost_unit)}</span>`;
 const variants=multi?`<details class="kw-compare" ${wheel?'open':''}><summary>${wheel?'各阶效果':'各级效果'}</summary>${keywordLevels(q,q.effects,at,wheel)}</details>`:'';
 const origin=q.derived_from_id&&referenceTargets.get(q.derived_from_id)?.q;
 const from=origin?`<div class="kw-from">源自 ${referenceButton(origin.id,origin.name_zh)}</div>`:'';
 const switcher=q.variation!=null?`<div class="seg face-variants" role="group" aria-label="卡牌形态">${q.card_image_variants.map((v,i)=>`<button data-ref-variation="${i}" aria-pressed="${q.variation===i}">${esc(v.label)}</button>`).join('')}</div>`:'';
 return [name,`<div class="kw-summary">${art}<div>${switcher}<div class="kw-meta">${cost}${esc(subtitle)}${!wheel&&multi?' · Lv.'+(at+1):''}</div>${text}${variationRule(q)}
 ${chips?'<div class="kw-chips">'+chips+'</div>':''}${from}</div></div>${conditionRows(q,tier)}${affectedActions(q)}${variants}${referenceLink(page,owner.name+' · '+(wheel?'命轮详情':'唤醒体档案'))}`]
}
function switchReferenceFace(index){
 const target=referenceTargets.get(modal.dataset.currentRef);
 if(!target?.q?.card_image_variants?.[index])return;
 const [name,body]=referenceCardView(target,undefined,index);
 $('header h2',modal).textContent=name;
 $('.dialog-body',modal).innerHTML=body;
 $('[data-ref-variation][aria-pressed=true]',modal).focus({preventScroll:true})
}
function referenceView(id,tier){
 const target=referenceTargets.get(id),r=lookup(id);
 if(target?.q)return referenceCardView(target,tier);
 if(target?.group==='relic_set'){
  const g=target.set,items=records.filter(r=>r.type==='relic'&&r.details.sets?.some(s=>s.id===id));
  return [g.name+'套装',`<div class="reading">星辰篇 · 造物组合</div><div class="set-panel">${setBonusRows(g)}</div><div class="deck kw-members">${items.map(tiny).join('')}</div>`]
 }
 if(target?.group==='wheel_event'){
  const r=target.owner,d=r.details,lines=d.enhancement.levels.slice(0,4).map(v=>v.effect.split('\n').at(-1));
  return [d.event_name,`<p class="reading">${esc(r.name)} · 活动加成</p>${keywordLevels(d,lines,tier,true)||esc(lines[0])}${referenceLink(route(r),r.name)}`]
 }
 if(!r)return;
 const d=r.details;
 if(r.type==='glossary'){
  const sources=r.related_ids.map(lookup).filter(Boolean);
  const more=d.realm_rules?r.name+' · 查看界域规则':'查看完整词条';
  const info=keywordDefinitions(r,tier);
  const related=sources.length&&sources.length<=8&&!d.realm_rules?`<div class="kw-related">${sources.map(s=>referenceLink(route(s),s.name)).join('')}</div>`:'';
  return [r.name,`<div class="kw-meta">${esc(r.role)}${d.rank_effects?' · E'+Math.min(3,tier??0):''}</div>${info}${related}${referenceLink(route(r),more)}`]
 }
 const img=d.skill_only?d.card_image:d.portrait||r.image?.path||d.card_image;
 const photo=img?`<img class="${d.skill_only?'kw-portrait':'kw-icon'}" alt="${d.skill_only?esc(r.name)+'牌面':''}" ${imageAttrs(img)}>`:'';
 return [r.name,`<div class="kw-summary">${photo}<div><p class="kw-meta">${esc([types[r.type],r.realm,r.role].filter(Boolean).join(' · '))}</p><p class="reading effect">${referenceText(d,r.summary,tier)}</p></div></div>${referenceLink(route(r),'查看'+r.name+'详情')}`]
}

// Keep the actual nodes so an open skill tab, focus, and scroll position survive a nested lookup.
const referenceHistory=[];
function showReference(el){
 const id=el.dataset.reference,tier=el.dataset.tier==null?undefined:Number(el.dataset.tier);
 if(modal.open&&modal.dataset.currentRef===id&&modal.dataset.currentTier===String(tier))return;
 const view=referenceView(id,tier);
 if(!view)return;
 if(modal.open){
  if(referenceHistory.length===18)referenceHistory.shift();
  referenceHistory.push({nodes:[...modal.childNodes],cls:modal.className,scroll:modal.scrollTop,focus:el,
   id:modal.dataset.currentRef,tier:modal.dataset.currentTier});
 }else referenceHistory.length=0;
 popup(view[0],view[1],'kw-dialog');
 modal.dataset.currentRef=id;modal.dataset.currentTier=String(tier);
 if(referenceHistory.length)$('header',modal).insertAdjacentHTML('afterbegin',`<button type="button" class="kw-back" data-ref-back aria-label="返回上一层" title="返回上一层">${icon('back',19)}</button>`);
 $('header button',modal).focus({preventScroll:true});
}
function backReference(){
 const saved=referenceHistory.pop();
 if(!saved)return;
 modal.className=saved.cls;
 modal.replaceChildren(...saved.nodes);
 modal.dataset.currentRef=saved.id||'';modal.dataset.currentTier=saved.tier||'';
 if(saved.focus?.isConnected)saved.focus.focus({preventScroll:true});
 modal.scrollTop=saved.scroll
}
modal.addEventListener('cancel',event=>{
 if(modal.classList.contains('kw-dialog')&&referenceHistory.length){event.preventDefault();backReference()}
});
modal.addEventListener('close',()=>{
 if(!modal.open){referenceHistory.length=0;delete modal.dataset.currentRef;delete modal.dataset.currentTier}
});
