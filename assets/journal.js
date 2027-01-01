"use strict";
// Stage rewards use the player's bracket on the missions that scale with keeper level.
function stageBand(s){
 return s.guide?.difficulties?.find(b=>accountLevel>=b.minimum&&accountLevel<=b.maximum)
}
function journalActions(s){
 const items=[];
 if(s.guide)items.push(btn('guide','关卡详情','book'));
 if(s.resonance_group)items.push(btn('resonances','共鸣','all'));
 return items.join('')
}
function journalBlock(s){
 const g=s.guide;
 if(!g)return '';
 const band=stageBand(s),rewards={...g.rewards};
 let chooser='';
 if(band){
  rewards.first_clear=band.first_clear;
  const rows=g.difficulties.map(b=>[b.minimum,`${b.minimum}–${b.maximum}`]);
  chooser=subHead('守密人等级',`<span class="journal-level">关卡 Lv.${band.level}</span>`)+fieldOptions('守密人等级','bracket',rows,band.minimum,'bracket-tabs')
 }
 const section=[['first_clear','首次通关'],['normal','通关奖励'],['perfect','三星奖励'],['daily','日常挑战']].filter(([k])=>rewards[k]?.length);
 const goals=g.objectives?.length?subHead('调查目标')+`<div class="journal-goals">${g.objectives.map(o=>`<p>${icon('pin',17)}${esc(o.name)}</p>`).join('')}</div>`:'';
 const stars=g.stars?.length?subHead('星级条件')+`<ol class="journal-stars">${g.stars.map((t,i)=>{
  const rule=`最终战 ${t.turns} 回合内取胜`;
  const quote=t.name.replace(/\s/g,'')===rule.replace(/\s/g,'')?'':`<small>${esc(t.name)}</small>`;
  return `<li><span aria-label="${i+1} 星">${icon('star',15).repeat(i+1)}</span><div>${rule}${quote}</div></li>`
 }).join('')}</ol>`:'';
 const loot=section.length?subHead('关卡奖励')+`<div class="bill journal-rewards">${section.map(([k,label])=>
  `<div><strong>${label}${k==='normal'&&g.first_clear_multiplier?`<small>首次 × ${g.first_clear_multiplier}</small>`:''}</strong><div>${itemsHtml(rewards[k])}</div></div>`).join('')}</div>`:'';
 return `<div class="journal-summary"><div>${esc([s.category,stageCaption(s)].filter(Boolean).join('　/　'))}</div>${g.description?`<p class="reading">${esc(g.description)}</p>`:''}</div>${goals}${chooser}${stars}${loot}`
}
function resonanceTree(s,focus){
 const g=atlas.resonances[s.resonance_group];
 const names=new Map(g.nodes.map(t=>[t.game_id,t.name]));
 const prerequisites=ids=>ids?.length?`<div class="resonance-pre">前置${ids.map(id=>`<button data-resonance="${id}">${esc(names.get(id))}${icon('right',13)}</button>`).join('')}</div>`:'';
 const rows=g.nodes.map(t=>{
  const base=t.levels[0],shared=t.levels.every(v=>String(v.prerequisites)===String(base.prerequisites));
  const notes=[...new Set(t.levels.map(v=>v.story).filter(Boolean))];
  return `<article class="resonance-node ${t.elite?'major':''}" data-node-id="${t.game_id}" tabindex="-1" ${t.game_id===focus?'aria-current="true"':''}>
   <h4>${esc(t.name)}${t.elite?'<small>精英</small>':''}</h4>${shared?prerequisites(base.prerequisites):''}
   ${t.levels.map(l=>`<div class="resonance-level"><div><span>Lv.${l.level}</span><small>${l.cost?'消耗 '+num(l.cost):'无消耗'}</small></div>
    <div>${shared?'':prerequisites(l.prerequisites)}<p class="effect">${rich(l.effect)}</p></div></div>`).join('')}
   ${notes.length?`<details class="lore"><summary>共鸣故事</summary><p>${esc(notes.join('\n'))}</p></details>`:''}
  </article>`
 }).join('');
 return subHead(g.name,`<small>${g.nodes.length} 项</small>`)+`<div class="resonance-grid">${rows}</div>`
}
function showJournal(section='guide',focus=0){
 const g=stage.resonance_group&&atlas.resonances[stage.resonance_group];
 const resonating=section==='resonances'&&g;
 if(!resonating&&!stage.guide)return;
 const tabs=g&&stage.guide?`<div class="journal-tabs">
  <button data-action="guide" aria-pressed="${!resonating}">关卡详情</button>
  <button data-action="resonances" aria-pressed="${!!resonating}">共鸣 · ${g.nodes.length}</button></div>`:'';
 popup(stage.name,tabs+`<section class="journal-page">${resonating?resonanceTree(stage,focus):journalBlock(stage)}</section>`,'wide journal');
 if(focus)jumpResonance(focus)
}
function jumpResonance(id){
 const target=$('[data-node-id="'+id+'"]',modal);
 if(!target)return;
 $('.resonance-node[aria-current]',modal)?.removeAttribute('aria-current');
 target.setAttribute('aria-current','true');
 target.focus({preventScroll:true});target.scrollIntoView({block:'center'})
}
function changeBracket(level){
 if(!stage.guide?.difficulties?.some(b=>b.minimum===level))return;
 accountLevel=level;
 const current=modal.scrollTop;
 $('.journal-page',modal).innerHTML=journalBlock(stage);
 modal.scrollTop=current;
 $('.bracket-tabs [aria-pressed=true]',modal)?.focus({preventScroll:true});
 $('.stage-head').outerHTML=stageHeading();
 for(const row of $$('.stage-row')){
  const s=stageIndex.get(+row.dataset.stage);
  if(s.guide?.difficulties)$('b',row).textContent='Lv.'+stageBand(s).level
 }
 selectCell(mapSelection)
}

// Branches are rooted in one of the selected cell's candidates. Preserve the chosen path
// in the dialog, even where several choices converge on the same event.
let eventTrail=[],eventHash='';
function openMapEvent(id){
 const node=mapNodes[mapSelection];
 const starts=node?.options.filter(o=>o.event_ids?.includes(id)).map(o=>o.event_id)||[];
 const queue=starts.map(root=>[{id:root}]),seen=new Set();
 for(const path of queue){
  const current=path.at(-1).id;
  if(seen.has(current))continue;
  seen.add(current);
  if(current===id){eventTrail=path;renderMapEvent();return}
  atlas.events[current].choices.forEach((c,i)=>{
   if(c.next_event)queue.push([...path,{id:c.next_event,choice:i}])
  })
 }
 toast('这个节点没有对应的事件')
}
function followMapEvent(id,index){
 const parent=atlas.events[eventTrail.at(-1).id];
 if(parent.choices[index]?.next_event!==id)return;
 eventTrail.push({id,choice:index});
 renderMapEvent()
}
function backMapEvent(){
 if(eventTrail.length<2)return;
 const {choice}=eventTrail.pop();
 renderMapEvent();
 $('.event-choice button[data-choice="'+choice+'"]',modal)?.focus({preventScroll:true})
}
function mapEventLink(){
 return location.protocol==='file:'?'index.html'+eventHash:new URL(eventHash,location.href).href
}
modal.addEventListener('close',()=>{
 if(modal.open||!eventHash)return;
 if(location.hash===eventHash)history.replaceState(null,'',eventHash.split('&event=')[0]);
 eventHash='';eventTrail=[]
});
function eventChoice(c,index){
 const label=esc(c.label);
 const go=c.next_event?`<button data-event-next="${c.next_event}" data-choice="${index}"><b>${label}</b><span>查看后续 ${icon('right',15)}</span></button>`:`<h4>${label}</h4>`;
 const grants=(c.relics||[]).map(r=>`<a class="field-link" href="#${r.id.replace(':','/')}/${r.variant_id}">${icon('all',16)}${esc(r.name)}${icon('right',14)}</a>`).join('');
 return `<article class="event-choice">${go}
  ${c.visible_when?'<small>出现条件　'+esc(c.visible_when)+'</small>':''}
  ${c.condition?'<small>选择条件　'+esc(c.condition)+'</small>':''}
  ${c.effect?'<div class="effect">'+rich(c.effect)+'</div>':''}
  ${(c.notes||[]).map(t=>'<small>'+esc(t)+'</small>').join('')}${grants}</article>`
}
function renderMapEvent(){
 const id=eventTrail.at(-1).id,e=atlas.events[id],node=mapNodes[mapSelection];
 const path=eventTrail.slice(1).map((v,i)=>atlas.events[eventTrail[i].id].choices[v.choice].label);
 const back=path.length?`<div class="event-path"><button class="field-link" data-event-back>${icon('back',16)}上一步</button><span>${esc(path.join(' → '))}</span></div>`:'';
 eventHash=nodeAnchor()+'&event='+id;
 if(location.hash!==eventHash)history.replaceState(null,'',eventHash);
 const body=`<section class="event-story"><div class="event-context"><span>${esc(stage.name)} · ${esc(node.coord)}</span>${btn('event-link','复制链接','link','quiet')}</div>
  ${back}<p>${esc(e.text)}</p><div class="event-decisions">${e.choices.map(eventChoice).join('')}</div>
  <a class="field-link" href="#map/find?event=${id}">${icon('map',17)}查看包含此事件的 ${num(e.stage_count)} 关${icon('right',15)}</a></section>`;
 popup(e.name,body,'map-event');
 const heading=$('header h2',modal);
 heading.tabIndex=-1;heading.focus({preventScroll:true})
}
