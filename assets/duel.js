"use strict";
// The four collections share paging and filters. Skills and tooltips use PvP identifiers only.
const duelLabels={
 pvp_kit:{name:'唤醒体',icon:'character',placeholder:'搜索唤醒体、牌名或效果'},
 pvp_wheel:{name:'命轮',icon:'wheel',placeholder:'搜索对弈命轮、角色或效果'},
 pvp_posse:{name:'钥令',icon:'posse',placeholder:'搜索对弈钥令、角色或效果'},
 pvp_state:{name:'词条',icon:'glossary',placeholder:'搜索状态、规则或效果'}
};
function archiveUnit(category){
 return ({relic:'件',pvp_kit:'组',pvp_wheel:'张',pvp_posse:'张',pvp_state:'条'})[category]||'项'
}
function duelCards(r){
 const d=r?.details;
 return d?.traphase_cards?[...d.traphase_cards,...(d.traphase_derived||[])]:[]
}
const duelOwners=new Map();
for(const r of records.filter(r=>isDuel(r.type))){
 for(const c of r.details.traphase_cards||[])duelOwners.set(c.skill_id,r)
}
function duelWords(c){
 return [c.name_en,c.name_zh,...c.aliases||[],c.effect,c.kind,c.skill_id,c.cost!=null?c.cost+' '+c.cost_unit:c.cost_mode,
  c.cost_unit==='算力'?c.cost+'费':'',...(c.keywords||[]).map(w=>lookup(w.id).name)]
}
function duelRoleIcon(role){
 const url=db.coverage.traphase.position_icons[role];
 return url?`<img class="position-mark" alt="" width="22" height="22" ${imageAttrs(url)}>`:icon(positionIcon[role],16)
}
function duelNav(v){
 return `<div class="duel-nav" role="group" aria-label="相位对弈分类">${duelTypes.map(key=>{
  const item=duelLabels[key];
  return `<button data-filter="category" data-val="${key}" aria-pressed="${v.category===key}">${icon(item.icon,19)}${item.name}<small>${libraryPools.get(key).length}</small></button>`
 }).join('')}</div>`
}
function updateDuelCounts(v){
 const terms=v.word.split(/\s+/).map(fold).filter(Boolean);
 for(const b of $$('.duel-nav button')){
  const key=b.dataset.val;
  const n=libraryPools.get(key).filter(r=>terms.every(w=>searchCache.get(r.id).includes(w))).length;
  $('small',b).textContent=n;
  b.title=duelLabels[key].name+' · '+n+' 项'
 }
}
function duelMatch(r,word){
 const terms=word.split(/\s+/).map(fold).filter(Boolean);
 if(!terms.length)return null;
 const names=[r.name,...r.aliases,...(r.details.pinyin||[])].map(fold);
 const hints=terms.filter(s=>!names.some(n=>n.includes(s)));
 if(!hints.length)return null;
 return duelCards(r).find(c=>[c.name_zh,c.name_en,...(c.aliases||[])].some(t=>hints.includes(fold(t))))||
  duelCards(r).find(c=>hints.every(w=>duelWords(c).some(t=>fold(t).includes(w))))
}
function duelSuggestion(word){
 const terms=word.split(/\s+/).map(fold).filter(Boolean);
 if(!terms.length)return '';
 for(const k of duelTypes){
  const hits=libraryPools.get(k).filter(r=>terms.every(w=>searchCache.get(r.id).includes(w)));
  if(!hits.length)continue;
  const href=hits.length===1?duelHref(hits[0],duelMatch(hits[0],word)):libraryAddress({category:k,word,parts:{},order:'default'});
  const name=hits.length===1?duelTitle(hits[0]):hits.length+' 项'+duelLabels[k].name;
  return `<div><a class="duel-cross duel-switch" href="${esc(href)}">${icon('pvp',18)}相位对弈 · ${esc(name)}${icon('right',15)}</a></div>`
 }
 return ''
}
function duelHref(r,c){
 return route(r)+(c?'/skill-'+c.skill_id:'')
}
function duelTitle(r){
 return r.type==='pvp_kit'?lookup(r.details.character_id).name:r.name
}
function duelPrice(c){
 if(c.cost!=null)return c.cost+' '+c.cost_unit;
 if(c.count>1)return '× '+c.count+' 张';
 if(c.cost_mode==='持有')return '持有';
 return ''
}
function duelRow(r){
 const d=r.details,kit=r.type==='pvp_kit',state=r.type==='pvp_state',c=d.traphase_cards?.[0];
 const word=browses[screen]?.word||'',match=duelMatch(r,word);
 const name=duelTitle(r),art=kit?c.card_image:state?d.icon:c.card_image;
 const emblem=art?`<img loading="lazy" decoding="async" alt="" ${imageAttrs(art)}>`:icon(topicIcon(d.topic),31);
 const cardMeta=kit?`<span class="kit-role">${duelRoleIcon(r.role)}${esc(r.role)}</span><span class="kit-hp">${icon('heart',15)}${num(d.traphase_hp)}</span>`:
  state?esc(d.topic):[duelPrice(c),r.rarity,r.realm,...d.owner||[]].filter(Boolean).map(s=>`<span>${esc(s)}</span>`).join('');
 const caption=match&&kit?`<b>${esc(match.name_zh)}</b> ${esc(match.effect)}`:esc(r.summary.replace(/^命轮：/,''));
 const skills=kit?`<div class="duel-mini">${d.traphase_cards.filter(q=>q.kind==='技能').map(q=>
  `<span ${q===match?'class="hit"':''}><i>${q.cost??'持'}</i>${esc(q.name_zh)}</span>`).join('')}</div>`:'';
 return `<article class="duel-entry library-card ${r.type}" data-position="${esc(r.role)}">
  <a href="${duelHref(r,match)}" aria-label="查看${esc(name)}">
   <span class="duel-art">${emblem}${kit?sigil(d.base_realm):''}</span>
   <div class="duel-id"><h3>${esc(name)}</h3><div class="duel-meta">${cardMeta}</div></div>
   <p>${caption}</p>${skills}
  </a>${starBtn(r)}</article>`
}
function topicIcon(topic){
 return {'伤害':'attack','防护':'shield','控制':'fate','目标':'mind','资源':'plus','回合':'reset','卡牌':'cards'}[topic]||'glossary'
}
function pvpHeading(r){
 const d=r.details,kit=r.type==='pvp_kit';
 const art=kit?d.portrait:d.icon||r.image?.path;
 const visual=art?`<img ${imageAttrs(art)} alt="">`:icon(topicIcon(d.topic),38);
 const meta=kit?`<span class="kit-role">${duelRoleIcon(r.role)}${esc(r.role)}</span><span class="kit-hp">${icon('heart',16)}生命 ${num(d.traphase_hp)}</span>`:esc(r.role);
 return `<div class="duel-heading" data-position="${esc(r.role)}"><span class="duel-emblem">${visual}</span><div>
  <div class="duel-path"><a href="#${kit?'pvp':r.type}">相位对弈 · ${duelLabels[r.type].name}</a></div>
  <h1>${esc(duelTitle(r))}</h1><div class="duel-meta">${meta}${r.realm?`<span>${realms[baseRealm(r)]?sigil(baseRealm(r)):''}${esc(r.realm)}</span>`:''}${r.rarity?`<span>${esc(r.rarity)}</span>`:''}</div>
 </div></div>`
}
function duelEffect(q){
 const words=new Map((q.keywords||[]).map(w=>[w.label,w.id]));
 const names=[...words.keys()].sort((a,b)=>b.length-a.length).map(w=>w.replace(/[.*+?^\x24{}()|[\]\\]/g,'\\$&'));
 const pattern=new RegExp('('+names.concat(['[+-]?\\d+(?:\\.\\d+)?%?']).join('|')+')','g');
 return q.effect.split(pattern).map((s,i)=>{
  if(i%2===0)return esc(s);
  if(!words.has(s))return `<em>${esc(s)}</em>`;
  const t=lookup(words.get(s));
  return `<button class="term duel-term" data-term="${t.id}" aria-haspopup="dialog" title="${esc(t.summary)}">${esc(s)}</button>`
 }).join('')
}
function duelCostTool(q){
 const s=q.scaling;
 if(!s)return '';
 return `<div class="duel-calc"><label>消耗算力 <input inputmode="numeric" type="number" min="0" step="1" value="1" data-scaling="${q.skill_id}" aria-label="${esc(q.name_zh)}消耗算力"></label>
  <span>${esc(s.stat)}　${s.base} + ${s.per_point} × X = <output aria-live="polite">${s.base+s.per_point}</output></span></div>`
}
function duelInput(el){
 const r=active.type==='character'?linked(active,'pvp_kit')[0]:active;
 const {base,per_point}=duelCards(r).find(q=>q.skill_id===+el.dataset.scaling).scaling;
 const x=el.valueAsNumber;
 $('output',el.closest('.duel-calc')).textContent=Number.isSafeInteger(x)&&x>=0&&Number.isSafeInteger(base+x*per_point)?num(base+x*per_point):'—'
}
function duelRelated(card,cards){
 const links=(card.linked_skill_ids||[]).map(id=>{
  const q=cards.find(c=>c.skill_id===id),other=duelOwners.get(id);
  if(q)return `<button class="duel-jump" data-jump="${id}">${esc(q.name_zh)}${icon('down',13)}</button>`;
  if(other)return `<a class="duel-jump" href="${route(other)}">${esc(other.name)}${icon('right',13)}</a>`;
  return ''
 }).join('');
 return links?`<div class="duel-links">${links}</div>`:''
}
function duelCardList(row){
 const cards=duelCards(row),split=row.details.traphase_cards.length;
 function item(q,i){
  const price=duelPrice(q),kind=q.kind==='技能'?'技能 '+['','Ⅰ','Ⅱ','Ⅲ'][Number(q.slot.slice(-1))]:q.kind;
  const meta=price?`<small>${esc(price)}</small>`:'';
  const burst=q.kind==='狂气爆发'||q.kind==='爆发升级';
  return `<article id="duel-${q.skill_id}" tabindex="-1" class="traphase-card${burst?' exalt':''}${i>=split?' extra':''}">
   ${cardFace(q,kind,'duel-'+i)}<div><h4>${esc(q.name_zh)}${meta}</h4>
    <div class="effect">${duelEffect(q)}</div>${duelCostTool(q)}${duelRelated(q,cards)}
   </div></article>`
 }
 const main=cards.slice(0,split).map(item).join('');
 const extra=cards.slice(split).map((q,i)=>item(q,i+split)).join('');
 const title=row.type==='pvp_kit'?'对弈卡组':types[row.type]+'效果';
 const help=row.type==='pvp_kit'?'<small>打击 × 2　技能 × 3　狂气爆发 × 1</small>':'';
 return subHead(title,help)+`<div class="traphase-list">${main}</div>`+(extra?subHead('衍生与变化')+`<div class="traphase-list">${extra}</div>`:'')
}
function pvpPanel(r){
 const row=r.type==='character'?linked(r,'pvp_kit')[0]:r,d=row.details;
 const kit=row.type==='pvp_kit',actor=lookup(d.character_id),base=lookup(d.parent_id);
 if(row.type==='pvp_state')return duelState(row);
 const to=r.type==='character'?row:kit?actor:base;
 const name=r.type==='character'?'独立卡组':kit?'唤醒体档案':'常规'+types[base.type];
 const link=`<a href="${route(to)}" class="duel-switch">${esc(name)}${icon('right',15)}</a>`;
 const intro=kit?`<p>${esc(row.summary)}</p>`:`<p>${esc((d.owner||[]).join('、'))}</p>`;
 const tab=r.type==='character'?subHead('相位对弈',link)+`<div class="duel-meta" data-position="${esc(row.role)}"><span class="kit-role">${duelRoleIcon(row.role)}${esc(row.role)}</span><span class="kit-hp">${icon('heart',16)}生命 ${num(d.traphase_hp)}</span></div>`:'';
 return tab+`<div class="duel-intro">${intro}${tab?'':link}</div>`+duelCardList(row)
}
function duelReferences(r){
 const matches=new Map();
 for(const [key,ids] of Object.entries(r.details.references||{})){
  const owner=lookup(key);
  for(const card of duelCards(owner)){
   if(ids.includes(card.skill_id)&&(!matches.has(card.skill_id)||owner.type==='pvp_kit'))matches.set(card.skill_id,{owner,card})
  }
 }
 return [...matches.values()]
}
function duelState(r){
 const refs=duelReferences(r).map(({owner,card})=>{
  const label=owner.type==='pvp_kit'?duelTitle(owner):owner.name===card.name_zh?types[owner.type]:owner.name;
  return `<a class="duel-ref" href="${duelHref(owner,card)}"><span>${esc(card.name_zh)}<small>${esc([label,duelPrice(card)].filter(Boolean).join(' · '))}</small></span>${icon('right',15)}</a>`
 });
 return subHead('对弈规则')+`<p class="reading duel-description">${esc(r.summary)}</p>`+
  (refs.length?subHead('相关卡牌',`<span>${refs.length}</span>`)+`<div class="duel-refs">${refs.join('')}</div>`:'')
}
function duelCopy(r){
 const d=r.details,lines=[`相位对弈 · ${duelLabels[r.type].name} · ${duelTitle(r)}`];
 if(r.type==='pvp_kit')lines.push(`${r.realm} · ${r.role} · 生命 ${d.traphase_hp}`);
 if(r.type==='pvp_state'){
  lines.push(r.summary);
  for(const {owner,card} of duelReferences(r))lines.push([duelTitle(owner),card.name_zh].filter((s,i,a)=>a.indexOf(s)===i).join(' · '))
 }else{
  for(const q of duelCards(r)){
   const label=[q.name_zh,q.kind,duelPrice(q)].filter(Boolean).join(' · ');
   lines.push(label+'　'+q.effect)
  }
 }
 lines.push(d.source_snapshot,r.sources[0].url);
 return lines.join('\n')
}
function duelCounterpart(r){
 const row=linked(r,'pvp_'+r.type)[0];
 return row?`<a class="duel-counterpart" href="${route(row)}">${icon('pvp',18)}相位对弈 · ${types[r.type]}效果${icon('right',15)}</a>`:''
}
function showDuelTerm(t){
 const art=t.details.icon?`<img ${imageAttrs(t.details.icon)} alt="">`:'';
 const count=duelReferences(t).length;
 popup(t.name,`<div class="duel-note">${art}<p class="reading">${esc(t.summary)}</p></div>
  <a class="duel-switch" href="${route(t)}">${count?'查看相关卡牌 · '+count:'词条详情'}${icon('right',16)}</a>`)
}
function jumpDuel(id,focus=true){
 const node=document.getElementById('duel-'+id);
 if(!node)return;
 document.querySelector('.traphase-card.target')?.classList.remove('target');
 node.classList.add('target');
 node.scrollIntoView({block:'center',behavior:'instant'});
 if(focus)node.focus({preventScroll:true})
}
