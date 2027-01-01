"use strict";

// The same source may affect several actions, including cards in a different part of a form.
const modifierTargets=new Map(),modifierChoices=new Map(),modifierScopes=new WeakMap();
let modifiersExpanded=false,starEffects=false,forgeLevel=1;
for(const {q} of referenceTargets.values()){
 for(const m of q?.modifiers||[]){
  if(!modifierTargets.has(m.source_id))modifierTargets.set(m.source_id,[]);
  modifierTargets.get(m.source_id).push(q)
 }
}
const modifierLabels={OverExalt:'超限',AbsoluteAxiom:'最终法则',Talent:'天赋',Rouse:'灵知觉醒',Soulforge:'灵塑'};
const isForge=m=>m.trigger==='Soulforge';
const modifierLevel=m=>m.level_axis==='skill'?level:isForge(m)?forgeLevel:1;
function modifierTerms(q){
 return (q.modifiers||[]).flatMap(m=>[m.name,m.label,m.game_skill_id,...m.effects])
}
function talentLevel(q){
 if(q.name_zh==='灵塑适性'&&currentTab!=='talents')return forgeLevel;
 return talentMax?q.max_level:1
}
function modifierControls(title){
 const toggle=`<button type="button" class="mod-toggle" data-op="toggleModifiers" aria-expanded="${modifiersExpanded}">${modifiersExpanded?'收起':'展开'}${icon('down',15)}</button>`;
 const env=ctr('关卡篇章',[0,1],Number(starEffects),'starEffects',i=>i?'星辰篇':'常规');
 const forge=starEffects?`<div class="forge-level"><span>灵塑适性</span>${ctr('灵塑适性等级',[1,2,3,4,5,6,7,8,9,10],forgeLevel,'forge')}</div>`:'';
 return `<div class="battle-tools">
  <div class="subhead"><h3>${esc(title)}</h3>${toggle}<span class="rule"></span><button class="battle-top" data-action="top" aria-label="回到顶部">${icon('up',17)}</button></div>
  <div class="effect-tools">${env}${levelSelect()}${forge}</div>
 </div>`
}
function modifierScope(q,m){
 if(!modifierScopes.has(m)){
  const source=referenceTargets.get(m.source_id)?.q;
  modifierScopes.set(m,{references:{...q.references,...source?.references,...m.references}})
 }
 return modifierScopes.get(m)
}
function modifierLabel(m,full){
 if(isForge(m))return (full?'星辰篇 · ':'')+'灵塑 Lv.'+forgeLevel;
 return full?m.label:modifierLabels[m.trigger]||m.label
}
function sourceLink(m){
 const prefix=m.trigger==='OverExalt'?'+4 · ':m.trigger==='AbsoluteAxiom'?'+12 · ':'';
 return referenceButton(m.source_id,prefix+m.name,undefined,'mod-link')
}
function selectedChanges(m){
 const at=value=>Array.isArray(value)?value[level-1]:value;
 return (m.changes||[]).map(c=>({...c,before:at(c.before),after:at(c.after)}))
}
function modifierEffect(q,m){
 const desc=m.effects[modifierLevel(m)-1];
 const caption=m.included?'<small class="mod-included">已计入牌面</small>':'';
 const changes=selectedChanges(m).map(c=>{
  const label=c.reference_id?referenceButton(c.reference_id,c.label):esc(c.label);
  return `<span>${label}<b>${esc(c.before)}</b><i>→</i><strong>${esc(c.after)}</strong></span>`
 }).join('');
 return (changes?'<div class="mod-diff">'+changes+'</div>':'')+
  `<div class="effect">${caption}${referenceText(modifierScope(q,m),desc)}</div>`
}
function modifierItem(q,m,full=false){
 const badge=modifierLabel(m,full&&!['OverExalt','AbsoluteAxiom'].includes(m.trigger));
 return `<div class="mod-item" data-trigger="${m.trigger}"><div class="mod-head">${referenceButton(m.source_id,badge,undefined,'mod-badge')}${sourceLink(m)}</div>${modifierEffect(q,m)}</div>`
}
function modifierRows(q,detail=false){
 if(!q.modifiers?.length)return '';
 const all=detail||modifiersExpanded;
 const rows=q.modifiers.filter(m=>detail||starEffects||!isForge(m));
 if(!rows.length)return '';
 if(all||rows.length===1){
  return `<div class="mod-list${detail?' mod-full':''}">${rows.map(m=>modifierItem(q,m,detail)).join('')}</div>`
 }
 const anchor=modifierChoices.get(q.id);
 const current=rows.find(m=>m.source_id===anchor)||(starEffects&&rows.find(isForge))||rows[0];
 const choices=rows.map(m=>`<button type="button" data-trigger="${m.trigger}" data-modifier="${esc(m.source_id)}" aria-pressed="${current===m}" title="${esc(m.label+' · '+m.name)}">${esc(modifierLabel(m,false))}</button>`).join('');
 return `<div class="mod-list" data-mod-card="${esc(q.id)}"><div class="mod-item">
  <div class="mod-head"><div class="mod-picks" role="group" aria-label="${esc(q.name_zh)}效果变化">${choices}</div>${sourceLink(current)}</div>
  <div aria-live="polite" aria-atomic="true">${modifierEffect(q,current)}</div></div></div>`
}
// Keep the first legible skill in view when a comparison changes row heights above it.
function updateBattleTools(op){
 const bar=$('.battle-tools'),edge=bar?.getBoundingClientRect();
 const old=edge?.top<=1&&$$('[data-ability]').find(x=>x.getBoundingClientRect().bottom>edge.bottom+35);
 const offset=old&&Math.max(0,edge.bottom-old.getBoundingClientRect().top);
 renderChapter();
 if(old){
  const card=$('[data-ability="'+CSS.escape(old.dataset.ability)+'"]');
  const top=$('.battle-tools').getBoundingClientRect().height;
  const pos=card.getBoundingClientRect();
  window.scrollBy(0,pos.top-top-6+Math.min(offset,Math.max(0,pos.height-105)));
 }
 $('#chapter [data-op="'+op+'"]:is([aria-pressed=true],[aria-expanded])')?.focus({preventScroll:true})
}
function selectModifier(button){
 if(button.getAttribute('aria-pressed')==='true')return;
 const box=button.closest('[data-mod-card]'),key=box.dataset.modCard;
 const q=referenceTargets.get(key).q,selected=q.modifiers.find(m=>m.source_id===button.dataset.modifier);
 modifierChoices.set(key,selected.source_id);
 for(const pick of $$('[data-modifier]',box))pick.setAttribute('aria-pressed',String(pick===button));
 $('.mod-link',box).outerHTML=sourceLink(selected);
 $('[aria-live]',box).innerHTML=modifierEffect(q,selected)
}
function affectedActions(q){
 const cards=modifierTargets.get(q.id);
 if(!cards)return '';
 return `<div class="affects"><span>关联技能</span>${cards.map(t=>referenceButton(t.id,t.name_zh,undefined,'mod-card')).join('')}</div>`
}
function standalonePassives(p){
 if(!p.battle_passive_ids?.length)return '';
 return `<div class="affects passive-links"><span>其他被动</span>${p.battle_passive_ids.map(id=>{
  const s=referenceTargets.get(id).q;
  return referenceButton(id,(s.potency_label||'天赋')+' · '+s.name_zh,undefined,'mod-card')
 }).join('')}</div>`
}
function copyModifiers(q){
 return (q.modifiers||[]).map(m=>{
  const changes=selectedChanges(m).map(c=>c.label+' '+c.before+' → '+c.after);
  return ['　'+modifierLabel(m,true)+' · '+m.name+(m.included?'（已计入牌面）':''),...changes,m.effects[modifierLevel(m)-1]].join('　')
 })
}
