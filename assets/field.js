"use strict";
// State belongs to the current detail screen. IDs in share links are validated against that record.
let fieldView={potency:1,from:1,to:60};
const foeMoves=f=>[...f.opening,...f.cycle,...f.alternate,...(f.alternatives||[])];
const foeFor=r=>r.details.combat_forms.find(f=>f.monster_id===fieldView.foe)||r.details.combat_forms[0];
const findFoe=(r,id)=>r.details.combat_forms.find(f=>foeMoves(f).includes(id));
function readFieldRoute(r,tab='',subtab=''){
 const d=r.details,read=(prefix,k=tab)=>k.startsWith(prefix+'-')?Number(k.slice(prefix.length+1)):0;
 fieldView={potency:1,from:1,to:60,story:d.stories?.find(x=>x.story_id===read('story',subtab))?.story_id||d.stories?.[0]?.story_id,
  piece:d.pieces?.find(x=>x.item_id===read('piece'))?.item_id||d.pieces?.[0]?.item_id};
 if(r.type!=='enemy')return;
 const move=d.enemy_skills.find(q=>q.skill_id===(read('skill',subtab)||read('skill')))?.skill_id;
 const config=d.combat_forms.find(f=>f.monster_id===read('foe'))||(move&&findFoe(r,move))||d.combat_forms[0];
 fieldView.foe=config.monster_id;
 fieldView.move=foeMoves(config).includes(move)?move:0
}
function fieldFocus(){
 if(!active)return;
 let target;
 if(active.type==='enemy'&&fieldView.move)target=$('#intent-'+fieldView.move);
 if(active.type==='character'&&currentTab==='profile'&&location.hash.includes('/story-'))target=$('#story-view');
 if(active.type==='covenant'&&location.hash.includes('/piece-'))target=$('#piece-view');
 if(target)target.scrollIntoView({block:'nearest'})
}
function fieldWords(r){
 const d=r.details;
 return [d.item_id,d.covenant_id,d.awaker_id,d.game_skill_id,d.position_alias,d.chapter,d.introduction,
  ...(d.outfits||[]).map(o=>o.name),...(d.stories||[]).flatMap(s=>[s.title,s.story_id]),
  ...(d.realm_rules||[]).flatMap(t=>[t.title,t.effect]),
  ...(d.pieces||[]).flatMap(p=>[p.item_id,p.name,...p.attributes]),
  ...(d.battle_types||[]),...(d.combat_forms||[]).map(f=>f.monster_id),
  ...(d.enemy_skills||[]).flatMap(q=>[q.skill_id,q.name,q.intent,q.effect])]
}
function fieldMatch(r,word){
 const d=r.details,base=route(r);
 if(!word||fold(r.name)===word)return '';
 const hit=(key,name)=>String(key)===word||fold(name).includes(word);
 if(r.type==='character'){
  const match=findDerivative(r,word);
  if(match)return base+'/skills/'+match.key
 }
 if(r.type==='wheel'&&d.derived_cards){
  const card=d.derived_cards.find(c=>fold(c.name)===word||c.game_ids.some(id=>String(id)===word))||d.derived_cards.find(c=>fold(c.name).includes(word));
  if(card){
   const tier=card.game_ids.indexOf(Number(word));
   return wheelCardRoute(r,card)+(tier>=0?'/e-'+tier:'')
  }
 }
 if(d.pieces){
  const piece=d.pieces.find(p=>hit(p.item_id,p.name));
  if(piece)return base+'/piece-'+piece.item_id
 }
 if(d.stories){
  const story=d.stories.find(s=>String(s.story_id)===word||fold(s.title)===word);
  if(story)return base+'/profile/story-'+story.story_id
 }
 if(!d.combat_forms||fold(r.name).includes(word))return '';
 const appearance=d.combat_forms.find(f=>String(f.monster_id)===word||fold(f.battle)===word);
 if(appearance)return base+'/foe-'+appearance.monster_id;
 const move=d.enemy_skills.find(q=>hit(q.skill_id,q.name))||d.enemy_skills.find(q=>fold(q.effect).includes(word)||fold(q.intent).includes(word));
 if(move)return base+'/foe-'+findFoe(r,move.skill_id).monster_id+'/skill-'+move.skill_id;
 return ''
}
function fieldOptions(label,kind,rows,chosen,cls=''){
 return `<div class="field-options ${cls}" role="group" aria-label="${esc(label)}">${rows.map(([id,html])=>
  `<button data-field="${kind}" data-value="${id}" aria-pressed="${id===chosen}">${html}</button>`).join('')}</div>`
}
function gallery(r,index=0,variant=0){
 const d=r.details,all=[{name:'初始外观',illustration:d.illustration,card_image:r.image.path},...(d.outfits||[])];
 index=(index+all.length)%all.length;
 const item=all[index],name=r.name+' · '+item.name;
 const path=variant?item.card_image:item.illustration;
 const switcher=all.length>1?fieldOptions('选择外观','outfit',all.map((o,i)=>[i,esc(o.name)]),index):'';
 const kind=fieldOptions('图像类型','picture',[[0,'立绘'],[1,'牌面']],variant);
 const arrow=(delta,title,glyph)=>all.length>1?`<button class="gallery-step" data-field="outfit" data-value="${index+delta}" aria-label="${title}">${icon(glyph,23)}</button>`:'';
 popup(name,`<div class="gallery-image" data-index="${index}" data-kind="${variant}">
  ${arrow(-1,'上一款外观','left')}
  <button class="art-surface" data-field="magnify" aria-label="查看原始尺寸" aria-pressed="false"><img class="full-image" ${imageAttrs(path)} alt="${esc(name)}"></button>
  ${arrow(1,'下一款外观','right')}</div><div class="gallery-tools">${switcher}${kind}</div>`,'art-gallery');
}
function fieldStory(r){
 const d=r.details,s=d.stories.find(x=>x.story_id===fieldView.story)||d.stories[0];
 if(!s)return '';
 const nav=fieldOptions('选择故事','story',d.stories.map(t=>[t.story_id,esc(t.title)]),s.story_id,'story-tabs');
 return nav+`<article class="story-text"><div>${esc(s.unlock)}</div>${s.text.split(/\n+/).map(p=>`<p>${esc(p)}</p>`).join('')}</article>`
}
function profileFiles(r){
 const d=r.details,g=pve(r).progression;
 const story=d.stories?.length?subHead('角色故事')+`<section id="story-view">${fieldStory(r)}</section>`:'';
 if(!g.affinity)return story;
 let total=0;
 const rows=g.affinity.map(t=>{
  total+=t.required;
  const list=(d.stories||[]).filter(s=>s.condition==='affinity'&&s.level===t.level);
  const chapters=list.map(s=>`<button class="field-link" data-field="story" data-value="${s.story_id}">${esc(s.title)}${icon('right',14)}</button>`).join('');
  return `<tr><td>Lv.${t.level}</td><td>${num(t.required)}</td><td>${num(total)}</td><td>${t.rewards.length?itemsHtml(t.rewards):''}${chapters||(!t.rewards.length?'—':'')}</td></tr>`
 }).join('');
 return story+`<details class="field-expand"><summary>同调率与奖励 <span>Lv.1 – ${g.affinity.length}</span></summary>
 <div class="table-wrap"><table><thead><tr><th>等级</th><th>本级所需</th><th>累计</th><th>解锁与奖励</th></tr></thead><tbody>${rows}</tbody></table></div></details>`
}
function pointsText(attr){
 return attr.map(a=>esc(a.name)+' +'+num(a.value)+esc(a.unit)).join('　')
}
function potencyTrack(r){
 const p=pve(r),steps=p.potencies,now=steps[fieldView.potency-1];
 const tiles=(kind,a,b)=>steps.slice(a,b).map(s=>{
  const name=(s.slot&&!s.slot.startsWith('E')?skillLabels[s.slot]+' · ':'')+s.name;
  return `<button class="${s.slot||s.level_cap_increase?'key-point':''}" title="${s.label} · ${esc(name)}" aria-label="${kind} ${s.label}，${esc(name)}" data-field="potency" data-value="${s.position}" aria-pressed="${s===now}" data-passed="${s.position<=now.position}">${s.label}</button>`
 }).join('');
 const summed=new Map();
 let cap=0;
 for(const n of steps.slice(0,now.position)){
  cap+=n.level_cap_increase||0;
  for(const a of n.attributes||[])summed.set(a.id,{...a,value:a.value+(summed.get(a.id)?.value||0)})
 }
 const gain=[pointsText(now.attributes||[]),now.level_cap_increase?'等级上限 +'+now.level_cap_increase:''].filter(Boolean).join('　');
 const total=[pointsText([...summed.values()]),cap?'等级上限 +'+cap:''].filter(Boolean).join('　');
 const q=[...p.enlightens,...p.deepening_skills].find(s=>s.id===now.skill_id);
 const skill=q?`<button class="field-link" data-skill="${esc(q.id)}">${esc(skillLabels[q.slot])}${icon('right',14)}</button>`:'';
 return `<div class="potency-steps">
  <div class="potency-group" role="group" aria-label="启灵"><span>启灵</span>${tiles('启灵',0,3)}</div>
  <div class="potency-group" role="group" aria-label="人格深化"><span>人格深化</span>${tiles('人格深化',3,15)}</div>
 </div>
 <div class="potency-info" aria-live="polite"><h4><span><b>${now.label}</b>${esc(now.name)}</span>${skill}</h4>
 ${q?`<p class="effect">${skillText(q,q.effects[Math.min(q.effects.length,level)-1])}</p>`:''}
 ${gain?`<p>本级　${gain}</p>`:''}${total?`<p>累计　${total}</p>`:''}</div>`
}
function talentCost(q){
 if(!q.talent_costs?.length)return '';
 const totals=new Map();
 const rows=q.talent_costs.map(t=>{
  for(const v of t.items)totals.set(v.item_id,{...v,quantity:(totals.get(v.item_id)?.quantity||0)+v.quantity});
  return `<div><strong>Lv.${t.level}</strong><div>${itemsHtml(t.items)}</div></div>`
 }).join('');
 return subHead('天赋升级材料')+`<div class="talent-cost">${itemsHtml([...totals.values()])}</div><details class="field-expand"><summary>逐级费用</summary><div class="bill">${rows}</div></details>`
}
function fieldExperience(r){
 const xp=pve(r)?.progression.experience||r.details.experience;
 if(!xp)return;
 const max=xp.length+(xp.at(-1)?1:0),from=fieldView.from,to=fieldView.to;
 return {max,from,to,total:xp.slice(from-1,to-1).reduce((a,b)=>a+b,0)}
}
function experienceText(r){
 const x=fieldExperience(r);
 return x?`Lv.${x.from} → ${x.to}　所需经验 ${num(x.total)}`:''
}
function experienceBox(r){
 const x=fieldExperience(r);
 if(!x)return '';
 const input=(key,label)=>`<label>${label}<input type="number" data-experience="${key}" min="1" max="${x.max}" step="1" inputmode="numeric" value="${x[key]}"></label>`;
 const quick=[...new Set([20,40,60,x.max])].map(n=>`<button data-field="target" data-value="${n}">Lv.${n}</button>`).join('');
 return subHead((r.type==='wheel'?'命轮':'唤醒体')+'升级经验')+`<section class="xp-box"><div>${input('from','当前等级')}${icon('right',16)}${input('to','目标等级')}<div class="xp-quick">${quick}</div></div>
 <output aria-live="polite">${experienceText(r)}</output></section>`
}
function updateExperience(el,commit=false){
 const key=el.dataset.experience,box=el.closest('.xp-box');
 if(!el.value&&!commit)return;
 const max=Number(el.max),value=Math.round(Math.min(max,Math.max(1,Number(el.value)||1)));
 fieldView[key]=value;
 if(fieldView.from>fieldView.to)fieldView[key==='to'?'from':'to']=value;
 for(const input of $$('input',box)){
  if(commit||input!==el)input.value=fieldView[input.dataset.experience]
 }
 $('output',box).textContent=experienceText(active);
 for(const button of $$('button',box))button.classList.toggle('selected',+button.dataset.value===fieldView.to)
}
function milestones(r){
 const milestones=pve(r).progression.milestones;
 if(!milestones?.length)return '';
 return `<details class="field-expand"><summary>升格条件与阶段奖励</summary><div class="bill">${milestones.map(s=>`<div><strong>上限 Lv.${s.level}</strong><div>${s.condition?`<p>${esc(s.condition)}</p>`:''}${s.attributes.length?`<p>${pointsText(s.attributes)}</p>`:''}${s.reward.length?itemsHtml(s.reward):''}</div></div>`).join('')}</div></details>`
}
function affinityGear(r){
 const ids=r.details.recommended_covenants;
 return ids?.length?subHead('游戏内推荐密契')+`<div class="build-items covenants">${ids.map(id=>tiny(lookup(id))).join('')}</div>`:''
}
function itemStory(d,title='物品故事'){
 if(!d.story)return '';
 const art=d.item_image?`<img alt="" ${imageAttrs(d.item_image)}>`:'';
 const alias=(d.memories||[]).map(x=>esc(x.name)).join('、');
 return `<details class="lore item-story"><summary>${art}${title}</summary>${alias?`<small>${alias}</small>`:''}<p>${esc(d.story)}</p></details>`
}
function piecesPanel(r){
 const d=r.details,p=d.pieces.find(t=>t.item_id===fieldView.piece)||d.pieces[0];
 const nav=fieldOptions('密契部位','piece',d.pieces.map(t=>[t.item_id,`<img ${imageAttrs(t.image)} alt=""><span>${t.slot}</span><span class="visually-hidden">${esc(t.name)}</span>`]),p.item_id,'piece-tabs');
 return nav+`<article class="piece-sheet"><h4>${esc(p.name)}</h4><div class="keywords">${p.attributes.map(a=>`<span class="keyword">${esc(a)}</span>`).join('')}</div><small>随机获得其中一项主属性</small><p class="reading">${esc(p.story)}</p></article>`
}
function covenantSources(d){
 return `<p class="reading">${esc(d.availability)}</p>`+(!d.farm_stages?.length?'':`<div class="encounter-links">${d.farm_stages.map(s=>`<a href="#map/${s.stage_id}">${esc(s.name)}<b>Lv.${s.level}</b>${icon('right',13)}</a>`).join('')}</div>`)
}

function foeVariantName(f,all){
 const options=all.filter(t=>t.battle===f.battle);
 return f.battle+(options.length>1?' '+(options.indexOf(f)+1):'')
}
function foeChips(ids,skills){
 const steps=[];
 for(const id of ids){
  if(steps.at(-1)?.id===id)steps.at(-1).repeat++;
  else steps.push({id,repeat:1})
 }
 return steps.map(({id,repeat})=>{
  const q=skills.get(id);
  return `<button data-field="intent" data-value="${id}"><img alt="" ${imageAttrs(q.icon)}>${esc(q.name)}${repeat>1?'<b>× '+repeat+'</b>':''}</button>`
 }).join('')
}
function foePanel(r){
 const d=r.details,f=foeFor(r),all=d.combat_forms,skills=new Map(d.enemy_skills.map(q=>[q.skill_id,q]));
 const forms=all.length>1?fieldOptions('战斗配置','foe',all.map(t=>[t.monster_id,`${foeVariantName(t,all)}<small>${num(t.stage_count)} 关</small>`]),f.monster_id,'foe-tabs'):'';
 const lines=[['起手',f.opening],['循环',f.cycle],['第二循环',f.alternate]].filter(([,ids])=>ids.length);
 const order=lines.map(([label,ids])=>{
  const chips=foeChips(ids,skills);
  return ids.length>10?`<details class="intent-more"><summary>${label} · ${ids.length} 次行动</summary><div>${chips}</div></details>`:`<div><span>${label}</span><div>${chips}</div></div>`
 }).join('');
 const rows=[...new Set(foeMoves(f))].map(id=>{
  const q=skills.get(id);
  const branches=q.alternatives?.length?`<div class="intent-branches">${foeChips(q.alternatives,skills)}</div>`:'';
  return `<article class="intent-card" id="intent-${id}" ${fieldView.move===id?'aria-current="true"':''}>
   <img ${imageAttrs(q.icon)} alt=""><div><h4>${esc(q.name)}<small>${esc(q.intent)}</small></h4>
   <p class="effect">${rich(q.effect)}</p>${branches}</div></article>`
 }).join('');
 const path='#map/find?'+new URLSearchParams({enemy:r.name,monster:f.monster_id});
 const link=`<a class="field-link" href="${esc(path)}">${forms?'本配置 · ':''}${num(f.stage_count)} 关${icon('right',14)}</a>`;
 const tags=[!forms&&f.battle,d['阶层'],d['怪物类型']].filter(Boolean).map(tag=>`<span class="keyword">${esc(tag)}</span>`).join('');
 return subHead('怪物档案',link)+forms+`<div class="foe-bio">${tags}${esc(f.description||r.summary)}</div>`+
  encounterPanel(r)+
  (rows?subHead('战斗意图')+`<section class="intent-order">${order}</section><div class="intent-grid">${rows}</div>`:'')
}
function seasonList(d,mode=''){
 const rows=d.seasons.filter(s=>mode?(s.mode||'主题赛季')===mode:s.current).sort((a,b)=>b.start_date.localeCompare(a.start_date));
 if(!mode)return subHead('赛季',`<small>${esc(d.as_of)} · UTC+8</small>`)+`<div class="current-seasons">${rows.map(s=>
  `<a href="${route(lookup(s.mode==='预组模式'?'mode:traphase-all-pick':'mode:traphase-draft-pick'))}"><span><strong>${esc(s.name)}</strong><time>${esc(s.start_date)} 开始</time></span>${icon('right',16)}</a>`).join('')}</div>`;
 return `<details class="field-expand"><summary>${esc(mode)} · 赛季记录 <span>${rows.length} 期</span></summary><ol class="arena-seasons">${rows.map(s=>`<li><time>${esc(s.start_date)}</time>${esc(s.name)}</li>`).join('')}</ol></details>`
}
function arenaGuide(d){
 const ranks=[...d.ranks].reverse().map(t=>`<li><strong>${esc(t.name)}</strong><span>${t.lower?num(t.lower)+'% – ':'前 '}${num(t.upper)}%</span></li>`).join('');
 const seasons=['预组模式','轮选模式','主题赛季'].map(name=>seasonList(d,name)).join('');
 const training=[['awakeners','唤醒体'],['wheels','命轮'],['keys','钥令']].map(([k,name])=>`<section><h4>${name}</h4><div class="deck">${d.training[k].map(id=>tiny(lookup(id))).join('')}</div></section>`).join('');
 return `<section class="arena-guide">${seasonList(d)}${subHead('段位与排名')}<ol class="arena-ranks">${ranks}</ol>
 ${subHead('训练阵容')}${training}
 ${seasons}</section>`
}
function openArenaGuide(){
 const mode=lookup('mode:traphase');
 popup('相位对弈手册',`<p class="reading">${esc(mode.summary)}</p>`+arenaGuide(mode.details.arena),'wide')
}
function fieldClick(el){
 const op=el.dataset.field,n=+el.dataset.value,r=active,base=route(r);
 const replace=(selector,content)=>{
  const box=$(selector);
  box.innerHTML=content;
  $('button[aria-pressed=true][data-field="'+op+'"]',box)?.focus({preventScroll:true})
 };
 switch(op){
  case 'outfit':case 'picture':{
   const {index,kind}=$('.gallery-image',modal).dataset;
   gallery(r,op==='outfit'?n:+index,op==='picture'?n:+kind);
   $('button[aria-pressed=true][data-field="'+op+'"]',modal)?.focus({preventScroll:true});break
  }
  case 'magnify':{
   const zoom=el.getAttribute('aria-pressed')!=='true';
   el.setAttribute('aria-pressed',zoom);
   el.setAttribute('aria-label',zoom?'适应窗口':'查看原始尺寸');
   el.scrollTop=zoom?(el.scrollHeight-el.clientHeight)/2:0;
   el.scrollLeft=zoom?(el.scrollWidth-el.clientWidth)/2:0;break
  }
  case 'story':
   fieldView.story=n;replace('#story-view',fieldStory(r));
   history.replaceState(null,'',base+'/profile/story-'+n);
   if(!el.closest('.story-tabs')&&el.isConnected)$('#story-view').scrollIntoView({block:'start'});
   break;
  case 'piece':
   fieldView.piece=n;replace('#piece-view',piecesPanel(r));history.replaceState(null,'',base+'/piece-'+n);break;
  case 'potency':fieldView.potency=n;replace('#potency-track',potencyTrack(r));break;
  case 'power-page':
  case 'power-form':changePower(el,n);break;
  case 'target':{
   const input=$('[data-experience="to"]');
   input.value=n;updateExperience(input,true);break
  }
  case 'foe':{
   fieldView.foe=n;fieldView.move=0;
   const art=$('.large-art.enemy img');
   if(art)art.outerHTML=`<img ${imageAttrs(artPath(r))} alt="${esc(r.name)}">`;
   replace('#chapter',foePanel(r));
   history.replaceState(null,'',base+'/foe-'+n);break
  }
  case 'intent':{
   const card=$('#intent-'+n);
   if(!card)break;
   fieldView.move=n;
   $('.intent-grid [aria-current]')?.removeAttribute('aria-current');
   card.setAttribute('aria-current','true');
   card.scrollIntoView({block:'nearest'});
   history.replaceState(null,'',base+'/foe-'+fieldView.foe+'/skill-'+n);break
  }
 }
}

// Realm names are linked as complete quoted phrases. A basic realm can be a suffix of an advanced name.
let realmReturn=null;
function skillText(q,text){
 if(!q.realm_change)return referenceText(q,text);
 const refs=Object.values(q.realm_change);
 return text.split(/(「[^」]+」)/g).map(chunk=>{
  const ref=refs.find(t=>'「'+t.name+'」'===chunk);
  return ref?`「<a class="term realm-link" href="${route(lookup(ref.id))}" title="查看${esc(ref.name)}的界域规则">${esc(ref.name)}</a>」`:referenceText(q,chunk)
 }).join('')
}
function realmPanel(r){
 const d=r.details,other=lookup(d.counterpart_id),pair=d.advanced?[other,r]:[r,other];
 const nav=pair.map((t,i)=>`<a href="${route(t)}" aria-current="${t===r?'page':'false'}">${sigil(d.base_realm)}<span><small>${i?'进阶界域':'基础界域'}</small>${esc(t.name)}</span></a>`).join('');
 const back=realmReturn?`<a class="field-link realm-back" href="${esc(realmReturn.href)}">${icon('back',15)}返回${esc(realmReturn.name)}</a>`:'';
 const rules=d.realm_rules.map(row=>`<div><dt>${esc(row.title)}</dt><dd class="effect">${referenceText(d,row.effect)}</dd></div>`).join('');
 const roster=linked(r,'character');
 return `<section class="realm-panel">${back}<nav aria-label="切换界域规则">${nav}</nav>
  <p class="reading">${referenceText(d,r.summary)}</p><dl class="realm-rules">${rules}</dl>
  ${subHead(d.advanced?'可激活此界域的唤醒体':'所属唤醒体')}<div class="deck">${roster.map(tiny).join('')}</div></section>`
}
function powerText(q,other){
 const shape=q.form_effects[Number(other)];
 return [q.name_zh+' · '+shape.name,...shape.sections.map(v=>v.title+'\n'+v.effect)].join('\n')
}
function powerBody(q,shapeIndex,index=0,dialog=false){
 const shapes=q.form_effects,shape=shapes[shapeIndex],items=shape.sections;
 const other=shapes[1-shapeIndex];
 const chooser=dialog?`<div class="field-options power-forms" role="group" aria-label="权能形态">${shapes.map((s,i)=>`<button data-field="power-form" data-value="${i}" aria-pressed="${i===shapeIndex}">${esc(s.name)}</button>`).join('')}</div>`:
  `<div class="power-switch"><strong>${esc(shape.name.split('·')[0])}权能${items.length===1?' · '+esc(items[0].title):''}</strong><a class="field-link" href="${esc(other.page.slice(10))}">${icon('compare',15)}切换至${esc(other.name.split('·')[0])}</a></div>`;
 const tabs=items.length>1?`<div class="field-options power-topics" role="group" aria-label="诞临权能">${items.map((s,i)=>`<button data-field="power-page" data-value="${i}" aria-pressed="${i===index}">${esc(s.title)}</button>`).join('')}</div>`:
  dialog?`<h5>${esc(items[0].title)}</h5>`:'';
 const rows=items[index].effect.split(/\n·/).map(s=>`<li>${referenceText(q,s.replace(/^·/,''))}</li>`).join('');
 return `${chooser}${tabs}<ul class="power-rules effect" aria-label="${esc(items[index].title)}" aria-live="polite">${rows}</ul>`
}
function powerCard(q){
 return `<article class="skill royal-power${form?' expanded':''}"><div class="skill-main"><header><small>天赋</small><h4>${esc(q.name_zh)}</h4></header>
  <div class="power-body" data-shape="${Number(form)}">${powerBody(q,Number(form))}</div></div>
  <div class="skills-bottom"><button class="inspect" data-skill="${q.id}" aria-label="查看王权神授详情">详情${icon('right',13)}</button></div></article>`
}
function changePower(el,n){
 const box=el.closest('.power-body'),q=pve(active).talents.find(t=>t.form_effects);
 const next=el.dataset.field==='power-form',shape=next?n:Number(box.dataset.shape);
 box.dataset.shape=String(shape);
 box.innerHTML=powerBody(q,shape,next?0:n,modal.open);
 $('button[data-field="'+el.dataset.field+'"][aria-pressed=true]',box)?.focus({preventScroll:true})
}
