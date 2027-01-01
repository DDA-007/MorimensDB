"use strict";
let currentTab='',level=1,attrLevel=60,rank=0,form=false,talentMax=false,defaultBonus=true,buildChoice=0;
const progress={from:10,to:60,skillFrom:1,skillTo:6,cards:1,exalt:1};
const bonusLabel={DeathResistance:'死亡抵抗',CritRate:'暴击率',RealmMastery:'界域精通',DamageAmplification:'伤害强效',SigilYield:'黑印掉落',AliemusRegen:'狂气回充',KeyflareRegen:'银钥充能',CritDamage:'暴击伤害'};
const statNames={constitution:'体质',attack:'攻击',defense:'防御',crit_rate:'暴击率',crit_damage:'暴击伤害',aliemus_regen:'狂气回充等级',keyflare_regen:'银钥充能等级',realm_mastery:'界域精通',sigil_yield:'黑印掉落',damage_amplification:'伤害强效',death_resistance:'死亡抵抗'};
const terms=new Map(records.filter(r=>r.type==='glossary'&&!r.details.realm_rules&&!r.details.keyword).map(r=>[r.name,r]));
const highlightTerms=[...terms.keys()].filter(t=>!['攻击','防御','体质','消耗','刻印','保留'].includes(t)).sort((a,b)=>b.length-a.length);
const wordPattern=new RegExp('('+highlightTerms.map(t=>t.replace(/[.*+?^$(){}|[\]\\]/g,'\\$&')).join('|')+'|[+−-]?\\d+(?:\\.\\d+)?[%％×]?)','g');
function rich(txt){
 return String(txt||'').split(wordPattern).map((s,i)=>i%2===0?esc(s):terms.has(s)?`<button class="term" data-term="${terms.get(s).id}" title="${esc(terms.get(s).summary)}">${esc(s)}</button>`:`<em>${esc(s)}</em>`).join('');
}
const linked=(r,type)=>r.related_ids.map(lookup).filter(x=>x?.type===type);
const pve=r=>r.details.pve_profile;
const statAt=r=>pve(r).stats.level_snapshots.find(l=>l.level===attrLevel);
const primary=r=>statAt(r)[defaultBonus?'community_default_primary':'raw_primary'];
const primaryNames=['constitution','attack','defense'];
function artPath(r){return r.type==='enemy'?foeFor(r).image:r.details.skill_only?r.details.card_image:form&&r.details.forms?r.details.forms.alternatives[0].image:r.image?.path}
function tiny(r){
 const art=r.details.portrait||r.image?.path;
 return `<a class="tiny tiny-${r.type}" href="${route(r)}">${art?`<img loading="lazy" alt="" ${imageAttrs(art)}>`:icon(subjectIcon(r))}<span>${esc(r.name)}<small>${esc([r.rarity,r.details.main_stat||r.role].filter(Boolean).join(' · '))}</small></span>${icon('right',16)}</a>`
}
function ctr(label,values,val,op,show=v=>v){
 return `<div class="seg" role="group" aria-label="${esc(label)}">${values.map(n=>`<button data-op="${op}" data-value="${n}" aria-pressed="${n===val}">${esc(show(n))}</button>`).join('')}</div>`
}
function subHead(title,act='',id=''){
 return `<div class="subhead" ${id?'id="'+id+'"':''}><h3>${esc(title)}</h3><span class="rule"></span>${act}</div>`
}
function panel(label,val,op=''){return `<div class="datum"><dt>${esc(label)}</dt><dd>${esc(val)}${op}</dd></div>`}
function levelSelect(){
 return `<div class="level-select"><span>技能等级</span>${ctr('技能等级',[1,2,3,4,5,6],level,'level')}</div>`
}
function focusedRelic(r){
 return r.type==='relic'&&focusVariant?r.details.variants.find(v=>v.id===focusVariant):null
}
function displayName(r){return (form&&r.details.forms?.alternatives[0].name_zh)||relicName(r,focusedRelic(r))}
let disposeMoviePreview=()=>{};
function moviePreview(r){
 const clips=window.MORIMENS_GAME_MOVIES?.[r.id];
 if(!clips?.length)return '';
 const nav=clips.length>1?`<button data-preview="prev" title="上一段" aria-label="上一段演出">${icon('left',15)}</button><span class="film-counter">1 / ${clips.length}</span><button data-preview="next" title="下一段" aria-label="下一段演出">${icon('right',15)}</button>`:'';
 return `<section class="film-preview" aria-label="游戏演出">
  <button class="film-open" data-action="game-video" aria-label="放大观看${esc(clips[0].label)}">
   <video muted loop autoplay playsinline preload="metadata" src="${esc(clips[0].src)}" aria-hidden="true"></video>
   <span class="film-zoom">${icon('zoom',15)}</span>
  </button>
  <div class="film-strip"><button data-preview="play" aria-label="暂停演出" title="暂停演出">${icon('pause',14)}</button><span class="film-title">${esc(clips[0].label)}</span>${nav}</div>
 </section>`
}
function watchMoviePreview(r){
 disposeMoviePreview();
 const box=$('.film-preview');
 if(!box)return;
 const clips=window.MORIMENS_GAME_MOVIES[r.id],video=$('video',box),open=$('.film-open',box),toggle=$('[data-preview=play]',box);
 let index=0,paused=false,inView=true,failed=false;
 const refresh=()=>{
  const key=failed?'reset':paused?'play':'pause';
  const label=failed?'重新加载演出':paused?'播放演出':'暂停演出';
  toggle.title=label;toggle.setAttribute('aria-label',label);
  toggle.innerHTML=icon(key,14);
  $('.film-title',box).textContent=failed?'重新加载':clips[index].label;
  box.classList.toggle('unavailable',failed);
 };
 const sync=()=>{
  if(!inView||document.hidden||modal.open||document.body.classList.contains('watching')||paused||failed||!box.isConnected){
   video.pause();return
  }
  video.play().catch(error=>{
   if(error.name==='NotAllowedError'&&box.isConnected){paused=true;refresh()}
  })
 };
 const show=n=>{
  index=(n+clips.length)%clips.length;
  failed=paused=false;refresh();
  if(clips.length>1)$('.film-counter',box).textContent=`${index+1} / ${clips.length}`;
  open.dataset.index=String(index);
  open.setAttribute('aria-label','放大观看'+clips[index].label);
  video.src=clips[index].src;sync()
 };
 video.muted=true;
 video.onerror=()=>{failed=true;refresh()};
 box.addEventListener('click',event=>{
  const op=event.target.closest('[data-preview]')?.dataset.preview;
  if(!op)return;
  event.stopPropagation();
  if(op==='play'&&!failed){paused=!paused;refresh();sync();return}
  show(index+(op==='prev'?-1:op==='next'?1:0))
 });
 const view=new IntersectionObserver(([entry])=>{inView=entry.isIntersecting;sync()});
 view.observe(box);
 const overlay=new MutationObserver(sync);
 overlay.observe(modal,{attributes:true,attributeFilter:['open']});
 overlay.observe(document.body,{attributes:true,attributeFilter:['class']});
 document.addEventListener('visibilitychange',sync);
 disposeMoviePreview=()=>{
  view.disconnect();overlay.disconnect();document.removeEventListener('visibilitychange',sync);
  video.onerror=null;video.pause();video.removeAttribute('src');video.load();
  disposeMoviePreview=()=>{}
 };
 sync()
}

function sidePanel(r){
 if(isDuel(r.type))return '';
 const art=artPath(r),name=esc(displayName(r));
 const links=r.type==='character'?linked(r,'wheel'):r.type==='wheel'?linked(r,'character'):[];
 const movies=(r.animations||[]).filter(a=>a.kind==='local');
 const actions=moviePreview(r)+(movies.length?btn('motion','动作','play'):'');
 return `<aside class="portrait">${art?`<button class="large-art ${r.type}${r.details.skill_only?' memory-art':''}" data-action="zoom" aria-label="放大${name}图片"><img ${imageAttrs(art)} alt="${name}"><span class="frame"></span>${!form&&r.details.illustration?`<span class="art-label">${r.details.outfits?'外观 · '+(1+r.details.outfits.length):'查看立绘'}</span>`:''}<span class="zoom">${icon('zoom',17)}</span></button>`:''}
 ${actions?`<div class="media-actions">${actions}</div>`:''}
 ${links.length?`<section class="relations">${subHead(r.type==='character'?'关联命轮':'关联唤醒体')}${links.map(tiny).join('')}</section>`:''}</aside>`;
}
function detailName(r){
 if(isDuel(r.type))return pvpHeading(r);
 const d=r.details,f=form&&d.forms?.alternatives[0],version=focusedRelic(r);
 const rarity=version?version.rarity:r.rarity;
 return `<div class="identity"><div>${labelLine(f?.name||version?.name_en||d.name_en||types[r.type])}<div class="title-row"><h1>${esc(displayName(r))}</h1>${rarity?`<span class="rarity">${esc(rarity)}</span>`:''}</div>
 <div class="identity-meta">${r.realm&&r.realm!=='无'?sigil(baseRealm(r))+(d.realm_id?`<a class="realm-name" href="${route(lookup(d.realm_id))}" title="查看界域规则">${esc(r.realm)}</a>`:d.realm_rules?(d.advanced?'进阶界域':'基础界域'):esc(r.realm)):''}${[d.realm_rules?null:r.role,d.main_stat,d.availability].filter(Boolean).map(m=>`<span>${esc(m)}</span>`).join('')}</div></div>
 ${d.forms?ctr('形态',[0,1],Number(form),'form',i=>['神王','诞临'][i]):''}</div>`
}
function renderDetail(r,tab,subtab=''){
 readFieldRoute(r,tab,subtab);
 derivativeTarget=r.type==='character'&&tab==='skills'&&subtab?findDerivative(r,fold(subtab)):null;
 derivedVariation=derivativeTarget?.index||0;
 focusVariant=r.details.variants?.find(v=>v.id===tab)?.id||(r.type==='relic'?r.details.variants[0].id:'');
 const i=entryIndex(r);
 const special=['character','wheel'].includes(r.type);
 const title=context==='star'?types.star:context==='pvp'?types.pvp:context==='book'&&allBooks(browses.book.category)?(browses.book.category?types.all:types.book):types[r.type]+(special?'图鉴':'');
 form=tab==='theophany'&&!!r.details.forms;
 document.title=displayName(r)+' · 忘却前夜图鉴';
 const previous=preserveFigure(r);
 buildChoice=Math.max(0,(r.details.builds||[]).findIndex(b=>b.default));
 main.innerHTML=`<div class="wrap detail">
 <div class="detail-nav"><div class="ret"><a href="${esc(backAddress())}" class="back">${icon('back')}返回${title}</a>
 <div class="arrows"><button data-action="prev" aria-label="上一项" title="${esc(listing[i-1]?.name)}" ${i<=0?'disabled':''}>${icon('left')}</button><span>${i+1} / ${listing.length}</span><button data-action="next" aria-label="下一项" title="${esc(listing[i+1]?.name)}" ${i+1>=listing.length?'disabled':''}>${icon('right')}</button></div></div>
 <div class="actions">${starBtn(r,true)}${special?btn('compare','对比','compare'):''}${btn('copy','复制资料','copy')}${btn('export','导出','download')}</div></div>
 <div class="d-layout ${special?'':'secondary'} ${r.image?.path&&!isDuel(r.type)?'':'no-art'}${r.details.realm_rules?' realm-detail':''}">${sidePanel(r)}<section class="d-main"><div class="detail-heading">${detailName(r)}${spritePanel(r,form,previous)}</div><div id="tabs"></div><div id="chapter"></div><div class="detail-foot">${btn('sources','查看资料来源','book','quiet')}<small>国际服　/　${db.generated_at}</small></div></section></div></div>`;
 watchFigure(previous,r,form);watchMoviePreview(r);switchTab((form&&subtab)||tab||'');
}
function switchTab(tab){
 const r=active;
 let items=r.type==='character'?[['skills','卡牌与技能','技能'],['talents','天赋与启灵','天赋'],['stats','等级属性','属性'],['materials','养成材料','养成'],['builds','配装参考','配装'],['profile','角色档案','档案']]:[];
 if(r.type==='character'&&linked(r,'pvp_kit').length)items.push(['pvp','相位对弈','对弈']);
 if(form)items=[['theophany','诞临权能'],['talents','天赋与启灵'],['builds','配装参考']];
 currentTab=items.find(v=>v[0]===tab)?.[0]||items[0]?.[0]||'';
 $('#tabs').innerHTML=items.length?`<nav class="tabs ${form?'':'full-tabs'}" aria-label="角色资料">${items.map(([key,name,short])=>`<button data-tab="${key}" aria-label="${name}" aria-pressed="${key===currentTab}"><span class="tab-long">${name}</span><span class="tab-short">${short||name}</span></button>`).join('')}</nav>`:'';
 renderChapter();
}
function renderChapter(){
 const r=active;
 $('#chapter').innerHTML=r.type==='character'?({skills:skillDeck,talents:talentsPanel,stats:statPanel,materials:materialPanel,builds:buildPanel,profile:bioPanel,pvp:pvpPanel,theophany:formPanel}[currentTab])(r):r.type==='wheel'?wheelPanel(r)+experienceBox(r)+itemStory(r.details,'命轮故事')+duelCounterpart(r)+recommendedFor(r):otherPanel(r);
}
function summaryStats(r){
 return `<dl class="primary-stats">${primaryNames.map((k,i)=>`<div><dt>${icon(['heart','attack','shield'][i],18)} ${statNames[k]}</dt><dd>${num(primary(r)[k])}</dd></div>`).join('')}</dl>`
}
const skillLabels={Strike:'基础打击',Defense:'基础防御',Skill1:'技能 Ⅰ',Skill2:'技能 Ⅱ',Rouse:'灵知觉醒',Exalt:'狂气爆发',OverExalt:'超限爆发',AbsoluteAxiom:'最终法则',E1:'启灵 Ⅰ',E2:'启灵 Ⅱ',E3:'启灵 Ⅲ'};
// A different skill ID can change the name, price and rules as well as the image.
let derivativeTarget=null,derivedVariation=0;
const derivativeIndex=new WeakMap();
function findDerivative(r,word){
 if(!word)return;
 if(!derivativeIndex.has(r)){
  const p=pve(r),terms=new Map();
  for(const q of [...(p.derived_effects||[]),...p.derived_cards]){
   const main={q,index:0,key:q.game_skill_id||q.game_state_id||q.id};
   for(const term of [q.id,...skillTerms(q)])if(term)terms.set(fold(term),main);
   q.card_image_variants?.forEach((v,index)=>{
    if(!v.game_skill_id)return;
    const entry={q,index,key:v.game_skill_id};
    terms.set(fold(v.name_zh),entry);terms.set(fold(v.game_skill_id),entry)
   })
  }
  derivativeIndex.set(r,terms)
 }
 return derivativeIndex.get(r).get(word)
}
function focusDerivative(){
 if(!derivativeTarget)return;
 const entry=$$('#chapter [data-skill]').find(b=>b.dataset.skill===derivativeTarget.q.id)?.closest('article');
 if(!entry)return;
 entry.classList.add('derived-focus');
 entry.tabIndex=-1;
 entry.focus({preventScroll:true});
 entry.scrollIntoView({block:'center'})
}
function cardVersion(q,index=derivedVariation){
 const v=q.card_image_variants?.[index];
 return v?.game_skill_id?{...q,name_zh:v.name_zh,cost:v.cost,game_skill_id:v.game_skill_id,card_image:v.path,variation:index}:q
}
function variationRule(q){
 const v=q.card_image_variants?.[q.variation];
 if(!v?.rule_id)return '';
 return `<p class="variant-rule">${referenceButton(v.rule_id,lookup(v.rule_id).name)}　额外生效 ${v.extra_activations} 次，在牌库中计作 ${v.deck_count} 张。</p>`
}
function cardFace(q,label,key=q.id){
 if(!q.card_image)return '';
 const upgrade=q.variation!=null;
 return `<button class="card-face" data-face="${esc(key)}" ${upgrade?'data-variation="'+q.variation+'"':''} aria-label="放大${esc(titleOf(q))}牌面${upgrade?'，可切换形态':q.card_image_variants?'，可切换人格':''}" aria-haspopup="dialog">
  <img alt="${esc(titleOf(q))}牌面" loading="lazy" decoding="async" width="406" height="614" ${imageAttrs(q.card_image)}>
  ${q.card_image_variants&&!upgrade?'<span class="face-count">双形态</span>':''}<span class="face-caption">${esc(label||'衍生卡')}</span><span class="face-zoom">${icon('zoom',13)}</span>
 </button>`
}
function facePreview(key,raw=false,variation=0){
 const duel=key.startsWith('duel-');
 const kit=duel?(isDuel(active.type)?active:linked(active,'pvp_kit')[0]):null;
 const owner=duel?lookup(kit.details.character_id)||kit:active;
 const p=pve(owner),cards=duel?duelCards(kit):[...p.cards,...p.exalts,...p.derived_cards,...p.enlightens,...p.deepening_skills];
 const base=duel?cards[+key.slice(5)]:cards.find(c=>c.id===key)||referenceTargets.get(key)?.q;
 if(!base?.card_image)return;
 const q=cardVersion(base,variation);
 const variants=q.card_image_variants||[],selected=variants[variation]||variants[0];
 const switcher=variants.length?`<div class="seg face-variants" role="group" aria-label="${q.variation!=null?'卡牌形态':'人格牌面'}">${variants.map((v,i)=>`<button data-face="${esc(key)}" data-variation="${i}" aria-pressed="${selected===v}" aria-label="${esc(v.label)}牌面">${esc(v.label)}</button>`).join('')}</div>`:'';
 const faces=$$('#chapter [data-face]').map(b=>b.dataset.face),index=faces.indexOf(key);
 const name=titleOf(q),kind=duel?q.kind:q.card_label||skillLabels[q.slot]||'衍生卡';
 const cost=duel?duelPrice(q):q.cost!=null?String(q.cost)+' '+(q.cost_unit||'算力'):q.count>1?'× '+q.count+' 张':'';
 const lv=duel?0:Math.min(level,q.effects.length);
 const effect=duel?q.effect:q.effects[lv-1];
 const next=(step,dir,title)=>`<button data-face="${esc(faces[(index+step+faces.length)%faces.length])}" aria-label="${title}" title="${title}">${icon(dir,18)}</button>`;
 const controls=index>=0&&faces.length>1?`<div class="face-pager">${next(-1,'left','上一张')}<span>${index+1} / ${faces.length}</span>${next(1,'right','下一张')}</div>`:'';
 const keepFocus=modal.open&&modal.classList.contains('face-view')?document.activeElement?.getAttribute('aria-label'):null;
 popup(duel?owner.name+' · 相位对弈':owner.name+' · 卡牌',`<div class="face-layout">
  <button class="face-large" data-face="${esc(key)}" data-original="${!raw}" aria-pressed="${raw}" aria-label="切换原图">
    <img ${imageAttrs(selected?.path||q.card_image)} alt="${esc(name)}${selected&&!selected.name_zh?` · ${esc(selected.label)}`:''}牌面" width="406" height="614">
    <span class="face-inscription"><small>${esc(kind)}${cost?'　·　'+esc(cost):''}</small><strong>${esc(name)}</strong></span>
  </button>
  <section><div class="face-tools">${controls}<button class="quiet" data-face="${esc(key)}" data-original="${!raw}" aria-label="切换卡牌文字">${icon('eye',16)}${raw?'显示文字':'查看原图'}</button></div>
   ${switcher}<h3 aria-live="polite">${esc(name)}${!duel&&q.effects.length>1?`<small>Lv.${lv}</small>`:''}</h3>
   <p class="face-meta">${esc([kind,cost].filter(Boolean).join(' · '))}</p>
    <div class="effect">${duel?duelEffect(q):skillText(q,effect)}</div>${variationRule(q)}${duel?'':conditionRows(q)}
   ${!duel&&q.keywords?.length?'<div class="kw-chips">'+keywordChips(q)+'</div>':''}
    ${duel?'':`<button class="btn" data-skill="${esc(key)}" data-variation="${variation}">技能详情 ${icon('right',15)}</button>`}
  </section>
 </div>`,'face-view');
 if(keepFocus)$$('[aria-label]',modal).find(el=>el.getAttribute('aria-label')===keepFocus)?.focus({preventScroll:true})
}
function skillBox(q,index='',small=false){
 if(q.form_effects)return powerCard(q);
 const s=q.slot,lev=q.family==='passive'?1:q.max_level?talentMax?q.max_level:1:level;
 const txt=q.effects?.[Math.min(lev,q.effects.length)-1]||q.description;
 const label=q.potency_label?(s.startsWith('E')?q.potency_label:q.potency_label+' · '+skillLabels[s]):skillLabels[s]||(q.max_level?'天赋  Lv.'+lev:q.family==='passive'?'天赋':q.derived_from?'衍生卡':'');
 const cost=q.cost!=null?`<span class="cost" title="${esc(q.cost_unit||'算力')}"><b>${esc(q.cost)}</b> ${costText(q.cost_unit||'算力')}</span>`:'';
 const keys=keywordChips(q);
 const face=cardFace(q,q.card_label||label);
 return `<article class="skill ${s||''} ${small?'compact':''} ${face?'illustrated':''}"><div class="skill-main">${face}<header>${label&&!face?`<small>${label}</small>`:''}<h4>${esc(titleOf(q))}</h4>${cost}</header>
 <div class="effect">${skillText(q,txt)}</div></div>${conditionRows(q)}${keys||q.id?`<div class="skills-bottom">${keys}${q.id?`<button class="inspect" data-skill="${q.id}" aria-label="查看${esc(titleOf(q))}详情" title="查看技能详情">详情${icon('right',13)}</button>`:''}</div>`:''}</article>`
}
function dimensionalImage(r){
 const item=lookup(r.details.dimensional_image_id);
 if(!item)return '';
 const v=item.details.variants[0];
 return `<article class="dimensional">${item.image?.path?`<img ${imageAttrs(item.image.path)} alt="">`:icon('relic',42)}<div><h3><a href="${route(item)}">${esc(item.name)}</a><span>专属造物</span></h3><p>${referenceText(item.details,gearText(v))}</p></div>${icon('right',17)}</article>`
}
function derivedDeck(p){
 const effects=p.derived_effects||[],cards=p.derived_cards.filter(q=>q.node_kind!=='option');
 const options=p.derived_cards.filter(q=>q.node_kind==='option');
 const variants=cards.find(q=>q.card_image_variants?.[1]?.rule_id)?.card_image_variants;
 const switcher=variants?ctr('衍生卡形态',variants.map((_,i)=>i),derivedVariation,'derivedVariation',i=>variants[i].label):'';
 const selected=cards.map(q=>cardVersion(q));
 const rule=selected.find(q=>q.card_image_variants?.[q.variation]?.rule_id);
 const deck=items=>`<div class="deck">${items.map(q=>skillBox(q)).join('')}</div>`;
 return (effects.length?subHead('衍生机制')+`<div class="derived-rules">${effects.map(q=>`<article>
  <h4><small>${esc(q.slot_label)}</small><button data-skill="${esc(q.id)}" aria-label="查看${esc(q.name_zh)}详情">${esc(q.name_zh)}${icon('right',14)}</button></h4>
  <div class="effect">${skillText(q,q.effects[0])}</div></article>`).join('')}</div>`:'')+
  (cards.length?subHead('衍生卡牌 · '+cards.length,switcher)+(rule?variationRule(rule):'')+deck(selected):'')+
  (options.length?subHead('附加效果 · '+options.length)+deck(options):'')
}
function skillDeck(r){
 const p=pve(r),basic=p.cards.filter(s=>['Strike','Defense'].includes(s.slot)),special=p.cards.filter(s=>!basic.includes(s));
 return dimensionalImage(r)+subHead('战斗技能',levelSelect())+`<div class="deck">${[p.exalts[0],...special,...basic].map(q=>skillBox(q)).join('')}</div>`+
 derivedDeck(p)+
 `<div class="hint">点击技能详情查看各等级的基础效果。</div>`
}
function talentsPanel(r){
 if(form){
  const [enlightens,talents]=r.details.forms.alternatives[0].upgradeGroups;
  return subHead('天赋',ctr('天赋等级',[0,1],Number(talentMax),'maxTalent',i=>i?'满级':'初始'))+
  '<div class="deck royal-talents">'+[...pve(r).talents.filter(q=>q.form_effects),...talents.entries].map(q=>skillBox(q)).join('')+'</div>'+
  subHead('启灵')+'<p class="hint">'+esc(enlightens.intro_zh)+'</p><div class="deck">'+enlightens.entries.map(q=>skillBox(q)).join('')+'</div>'
 }
 const p=pve(r),ranked=[...p.enlightens,...p.deepening_skills];
 const special=lookup(r.details.dimensional_image_id);
 return subHead('天赋',ctr('天赋等级',[0,1],Number(talentMax),'maxTalent',i=>i?'满级':'初始'))+
 `<div class="deck${r.details.forms?' royal-base':''}">${p.talents.map(q=>skillBox(q)).join('')}</div>`+subHead('启灵与人格深化',ranked.some(q=>q.effects.length>1)?levelSelect():'')+
 `<div id="potency-track">${potencyTrack(r)}</div><div class="deck">${ranked.map(q=>skillBox(q)).join('')}</div>`+(special?subHead('专属造物')+tiny(special):'')
}
function buildPanel(r){
 const all=r.details.builds||[],b=all[buildChoice];
 const owned=linked(r,'wheel');
 const relic=lookup(r.details.dimensional_image_id);
 const links=owned.length?subHead('关联命轮')+'<div class="deck">'+owned.map(tiny).join('')+'</div>':'';
 const gear=(name,rows)=>rows.length?subHead(name)+rows.map(item=>`<article class="gear-link">${tiny(item)}${item.details.effect_levels?'<small>守密人 Lv.'+accountLevel+'</small>':''}<div class="effect">${rich(gearText(item.details,item.id))}</div></article>`).join(''):'';
 const pieces=affinityGear(r)+gear('关联钥令',linked(r,'posse'))+gear('专属造物',relic?[relic]:[]);
 if(!b)return links+pieces;
 const tabs=all.length>1?ctr('配装方向',all.map((_,i)=>i),buildChoice,'build',i=>all[i].name):'';
 const priority=b.substats.map(keys=>`<span>${esc(keys.join(' / '))}</span>`).join(icon('right',13));
 return subHead('配装方向'+(tabs?'':' · '+b.name),tabs)+`<div class="build-banner">
 <div><small>命轮主属性</small><strong>${esc(b.main_stats.join(' / ')||'未指定')}</strong></div>
 <div><small>副属性优先级</small><div class="priorities">${priority||'未指定'}</div></div></div>
 ${b.note?'<p class="hint">'+esc(b.note)+'</p>':''}
 ${subHead('推荐命轮')}<div class="build-groups">${b.wheels.map(g=>`<section><h4>${esc(g.label)}</h4><div class="build-items">${g.ids.map(i=>tiny(lookup(i))).join('')}</div></section>`).join('')}</div>
 ${subHead('配装推荐密契')}<div class="build-items covenants">${b.covenants.map(i=>tiny(lookup(i))).join('')}</div>
 ${links}${pieces}`
}
function recommendedFor(r){
 const names=new Map();
 for(const b of r.details.recommended_for||[]){
  if(!names.has(b.character_id))names.set(b.character_id,new Set());
  names.get(b.character_id).add(b.label)
 }
 if(!names.size)return '';
 return subHead('推荐搭配')+`<div class="deck use-by">${[...names].map(([id,labels])=>{
  const c=lookup(id);
  return `<a class="tiny" href="${route(c)}/builds"><img alt="" loading="lazy" ${imageAttrs(c.details.portrait)}><span>${esc(c.name)}<small>${esc([...labels].join(' / '))}</small></span>${icon('right',16)}</a>`
 }).join('')}</div>`
}
function formPanel(r){
 const f=r.details.forms.alternatives[0];
 return dimensionalImage(r)+`<div class="form-lead">${levelSelect()}</div>`+f.skillGroups.map(g=>subHead(g.title_zh)+(g.intro_zh?`<p class="hint">${esc(g.intro_zh)}</p>`:'')+`<div class="deck">${g.entries.map(q=>skillBox(q)).join('')}</div>`).join('')
}
function statPanel(r){
 const stats=pve(r).stats,s=statAt(r),levels=stats.level_snapshots.map(v=>v.level);
 return subHead('等级属性',ctr('属性模型',[1,0],Number(defaultBonus),'bonus',i=>i?'默认加成':'零加成'))+
 `<div class="stat-section"><div class="stat-level"><span>Lv. ${attrLevel}</span>${ctr('角色等级',levels,attrLevel,'attr')}</div>${summaryStats(r)}
 <dl class="datum-grid">${stats.fury?panel('初始狂气',stats.fury.start)+panel('狂气上限',stats.fury.maximum):''}${Object.entries(s.substats).map(([key,value])=>panel(statNames[key]||key,num(value)+stats.substat_units[key])).join('')}</dl></div>
 <p class="hint">基础属性加成　+${defaultBonus?stats.source_default_bonus_levels:0} 级　·　副属性为灵知深化前数值</p>
 ${subHead('成长表')}<div class="table-wrap"><table><thead><tr><th>等级</th><th>体质</th><th>攻击</th><th>防御</th></tr></thead><tbody>${stats.level_snapshots.map(a=>`<tr class="${a.level===attrLevel?'current':''}"><td><button data-op="attr" data-value="${a.level}">Lv.${a.level}</button></td>${primaryNames.map(k=>`<td>${a[defaultBonus?'community_default_primary':'raw_primary'][k]}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
}
function itemsHtml(items){
 return items.map(i=>`<span class="material">${esc(titleOf(i))}<b>× ${num(i.quantity)}</b></span>`).join('')||'<span class="hint">无消耗</span>'
}
function budget(r){
 const p=pve(r).progression,counts=new Map();
 function add(rows,mult=1){for(const it of rows){const name=titleOf(it);counts.set(name,(counts.get(name)||0)+it.quantity*mult)}}
 for(const s of p.breakthroughs)if(s.level_from>=progress.from&&s.level_to<=progress.to)add(s.items);
 for(const s of p.skills)if(s.level>=progress.skillFrom&&s.level<progress.skillTo){add(s.command_items,progress.cards);add(s.exalt_items,progress.exalt)}
 return [...counts].filter(([,q])=>q).map(([name,quantity])=>({name,quantity}))
}
function materialPanel(r){
 const p=pve(r).progression,levels=[10,20,30,40,50,60],skills=[1,2,3,4,5,6];
 const sel=(key,txt,list,unit='Lv.')=>choice('budget-'+key,txt,list.map(n=>[n,unit+n]),progress[key]);
 return subHead('材料计算',btn('copyBudget','复制清单','copy','quiet'))+`<div class="calc">
 <div class="calc-options"><div><span>升格上限</span>${sel('from','当前上限',levels)} → ${sel('to','目标上限',levels)}</div>
 <div><span>技能等级</span>${sel('skillFrom','当前技能',skills)} → ${sel('skillTo','目标技能',skills)}</div>
 <div><span>指令卡</span>${sel('cards','指令卡数量',[0,1,2,3,4,5],'× ')}</div>
 <div><span>狂气爆发</span>${sel('exalt','是否升级狂气爆发',[0,1],'× ')}</div></div>
 <div class="totals">${itemsHtml(budget(r))}</div></div>
 <p class="hint">合计所选等级区间的升格与技能升级材料。</p>
 ${experienceBox(r)}
 ${subHead('逐阶升格')}${milestones(r)}<div class="bill">${p.breakthroughs.map(s=>`<div><strong>${s.level_from} → ${s.level_to}</strong><div>${itemsHtml(s.items)}</div></div>`).join('')}</div>
 ${subHead('技能升级 · 单张费用')}<div class="bill">${p.skills.map(s=>`<div><strong>Lv.${s.level} → ${s.level+1}</strong><div><section><small>指令卡</small>${itemsHtml(s.command_items)}</section><section><small>狂气爆发</small>${itemsHtml(s.exalt_items)}</section></div></div>`).join('')}</div>`;
}
function bioPanel(r){
 const d=r.details,b=d.bio||{};
 const meta={'登场日期':d.release_date,'篇章':d.chapter,'所属阵营':b.faction||d.faction_en,'性别':b.Gender_zh||({'Male':'男','Female':'女'})[b.gender],'生日':b.birthday,'身高':b.Height_zh||b.height,'体重':b.Weight_zh||b.weight,'灵知指数':b.gnosticIndex,'配音':b.VoiceActor_zh||b.voiceActor,'画师':b.Painter_zh,'获取方式':d.wiki_acquisition?.join('、')||d.availability};
 return subHead('角色档案')+`<p class="reading">${esc(d.introduction||r.summary)}</p><div class="keywords">${d.traits?.map(t=>`<span class="keyword">${esc(t)}</span>`).join('')||''}</div>
 <dl class="datum-grid">${Object.entries(meta).filter(([,v])=>v&&!/^[?？]+$/.test(String(v))).map(([k,v])=>panel(k,v)).join('')}</dl>`+
 profileFiles(r)+(pve(r).cards.some(q=>q.flavor)?subHead('卡牌故事')+pve(r).cards.concat(pve(r).exalts).filter(q=>q.flavor).map(q=>`<details class="lore"><summary>${esc(titleOf(q))}</summary><p>${esc(q.flavor)}</p></details>`).join(''):'')
}
const rankLabel=i=>i>3?'E3 + '+(i-3):'E'+i;
const wheelLevel=r=>r.details.enhancement.levels[r.details.enhancement.upgradable===false?0:rank];
function wheelPanel(r){
 const d=r.details,a=d.enhancement,l=wheelLevel(r);
 if(a.upgradable===false)return subHead('纪念命轮效果')+
  `<article class="wheel-effect"><div class="wheel-stat"><span>${referenceText(d,d.main_stat,l.effect_rank)}</span><b>+${esc(l.main_stat)}</b></div><div class="effect">${referenceText(d,l.effect,l.effect_rank)}</div></article>`;
 return subHead('命轮效果',ctr('命轮效果等级',[0,1,2,3],Math.min(rank,3),'rank',rankLabel))+
 `<article class="wheel-effect"><div class="wheel-stat"><span>${referenceText(d,d.main_stat,l.effect_rank)}</span><b>+${esc(l.main_stat)}</b><small>${rankLabel(rank)}</small></div>
 <div class="effect">${referenceText(d,l.effect,l.effect_rank)}</div><div class="range-head"><label for="refine">强化等级</label><span>${rankLabel(rank)}</span></div><div class="range-row"><button data-op="rank" data-value="${rank-1}" aria-label="强化降低" ${rank?'':'disabled'}>${icon('minus',16)}</button><input type="range" id="refine" min="0" max="15" step="1" value="${rank}"><button data-op="rank" data-value="${rank+1}" aria-label="强化提高" ${rank===15?'disabled':''}>${icon('plus',16)}</button></div><p class="hint">${a.scaling.perLevel==='0'?'此命轮主属性保持不变。':'E0 至 E3 改变效果。E3 之后每强化一级，'+esc(d.main_stat)+'增加 '+esc(a.scaling.perLevel)+'，效果维持 E3。'}</p></article>
 ${wheelCards(r,l.effect_rank)}
 ${subHead(a.derived_growth?'衍生牌强化':'效果对照')}<div class="rank-list">${wheelRanks(d,l)}</div>
 <details class="lore"><summary>查看英文效果</summary><p>${esc(resolveEn(a.reference_en,a.parameters,l.effect_rank+1))}</p></details>`
}
function resolveEn(s,args={},lv=1){
 const values=k=>{
  const a=args[k];
  if(!a)return '〔'+k+'〕';
  if(a.kind==='computed')return a.baseFormula==='fixed'?a.baseValue:'('+a.baseFormula.replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase()+' × '+a.multiplier+')';
  const v=a.values?.[Math.min(lv,a.values.length)-1]??a.value??(a.base!=null?num(+a.base+(lv-1)*Number(a.gainPerLevel||0)):'—');
  return v+(a.stat?'% '+a.stat:'')
 };
 return String(s||'').replace(/\{plural:\[([^\]]+)\]\|([^|]+)\|([^}]+)\}/g,(_,k,a,b)=>Number(values(k))===1?a:b).replace(/\[(?:[\w{}]+:)?(\w+)\]/g,(_,k)=>values(k)).replace(/\{([^{}]+)\}/g,(_,inner)=>inner.split('|').at(-1).replace(/^(derived|overlay|ordinal):/,'')).replace(/<\w+:(.*?)>/g,'$1');
}
function encounterLink(name,category=''){
 return '#map/find?'+new URLSearchParams({enemy:name,...(category?{category}:{})})
}
function encounterPanel(r){
 const data=r.details.map_encounters;
 if(!data)return '';
 const places=Object.entries(data.categories).map(([k,n])=>`<a href="${esc(encounterLink(r.name,k))}">${esc(k)}<b>${num(n)}</b></a>`);
 return subHead('出没关卡',`<a class="quiet" href="${esc(encounterLink(r.name))}">全部 ${num(data.stage_count)} 关${icon('right',15)}</a>`)+
  `<div class="encounter-links">${places.join('')}</div>`
}
function otherPanel(r){
 if(isDuel(r.type))return pvpPanel(r);
 if(['posse','relic'].includes(r.type))return gearPanel(r)+(r.type==='posse'?itemStory(r.details,'钥令故事')+duelCounterpart(r):'');
 const d=r.details,links=r.related_ids.map(lookup).filter(Boolean);
 if(r.type==='covenant')return subHead('密契套装效果')+`<div class="set-grid">${d.sets.map(s=>`<article class="skill"><h4>${s.count} 件套</h4><p class="effect">${rich(s.effect)}</p></article>`).join('')}</div>${subHead('密契部位')}<section id="piece-view">${piecesPanel(r)}</section>${subHead('获取方式')}${covenantSources(d)}${recommendedFor(r)}`;
 if(r.type==='orison')return subHead('刻印效果')+`<div class="set-grid">${variantOrder(d.variants).map(s=>`<article class="skill" data-variant="${s.id}" ${focusVariant===s.id?'aria-current="true"':''}><header><img class="rune" alt="" ${imageAttrs(s.image)}><h4>${esc(s.tier)} · ${esc(r.name)}</h4></header><p class="effect">${rich(s.effect)}</p></article>`).join('')}</div>`;
 if(r.type==='enemy')return foePanel(r);
 if(d.realm_rules)return realmPanel(r);
 if(r.type==='glossary')return glossaryPanel(r);
 const trans={opponent_type:'对手',match_format:'对局形式',rulesets:'规则',competition_form:'比赛形式',lineup_selection:'阵容选择',relic_type_en:'分类',variant_count:'变体数量',mode:'玩法',unlock:'解锁'};
 const facts=Object.entries(d).filter(([k,v])=>(trans[k]||/[\u4e00-\u9fa5]/.test(k))&&v&&typeof v!=='object');
 return (subHead(types[r.type])+
 `<div class="reading">${esc(r.summary||'')}${d.description_en?`<p>${esc(resolveEn(d.description_en,d.effect_args))}</p><small>初始效果</small>`:''}</div><dl class="datum-grid">${facts.map(([k,v])=>panel(trans[k]||k,v)).join('')}</dl>`)+
 (r.id.startsWith('mode:traphase')?`<a class="duel-counterpart" href="#pvp">${icon('pvp',18)}查看相位对弈卡组${icon('right',15)}</a>`:'')+
 (d.arena?arenaGuide(d.arena):d.season_mode?seasonList(lookup('mode:traphase').details.arena,d.season_mode):'')+
 (links.length?subHead('关联档案')+`<div class="deck">${links.map(tiny).join('')}</div>`:'')
}
function dataForCopy(r){
 if(r.details.realm_rules)return [r.name,r.summary,...r.details.realm_rules.map(v=>v.title+'　'+v.effect)].join('\n');
 if(isDuel(r.type))return duelCopy(r);
 if(r.type==='character'&&currentTab==='pvp')return duelCopy(linked(r,'pvp_kit')[0]);
 if(['posse','relic'].includes(r.type))return gearCopy(r);
 if(r.type==='wheel'){const l=wheelLevel(r);return [r.name,r.rarity,r.realm,r.details.enhancement.upgradable===false?'纪念命轮':rankLabel(rank),r.details.main_stat+' +'+l.main_stat].join(' · ')+'\n'+[l.effect,...wheelCardText(r,l.effect_rank),r.sources[1]?.url].filter(Boolean).join('\n')}
 if(r.type==='character'){
  const p=pve(r),s=primary(r);
  const lines=[r.name+' · '+r.rarity+' · '+r.realm+' · '+r.role,r.summary,'Lv.'+attrLevel+(defaultBonus?' 默认加成':' 零加成')+'　'+primaryNames.map(k=>statNames[k]+' '+s[k]).join(' / ')];
  if(form&&currentTab!=='builds'){
   const alt=r.details.forms.alternatives[0],groups=currentTab==='talents'?alt.upgradeGroups:alt.skillGroups;
   const out=[alt.name_zh+' · '+(currentTab==='talents'?'天赋与启灵':'诞临权能 Lv.'+level)];
   if(currentTab==='talents')for(const q of p.talents)if(q.form_effects)out.push(powerText(q,true));
   for(const g of groups){
    out.push('【'+g.title_zh+'】',g.intro_zh||'');
    for(const q of g.entries){
     const idx=q.max_level?(talentMax?q.max_level:1):Math.min(level,q.effects.length);
     out.push(q.name_zh+(q.effects.length>1?' Lv.'+idx:'')+(q.cost!=null?' · '+q.cost+' '+q.cost_unit:'')+'　'+q.effects[idx-1]);
     if(q.upgrade?.effects)out.push(q.upgrade.name_zh+'　'+q.upgrade.effects[idx-1]);
    }
   }
   out.push(groups[0].entries[0].source_url);
   return out.filter(Boolean).join('\n')
  }
  if(currentTab==='materials')return materialText(r);
  if(['builds','stats','profile'].includes(currentTab)){
   const url=currentTab==='builds'?r.details.builds?.[buildChoice]?.source_url:'';
   return displayName(r)+'\n'+$('#chapter').innerText+'\n'+(url||r.sources.find(s=>s.url.includes('skeydb.com'))?.url||r.sources[0].url)
  }
  for(const k of pveSections)for(const base of p[k]||[]){
   const q=k==='derived_cards'?cardVersion(base):base;
   if(q.form_effects){lines.push(powerText(q,false));continue}
   // The same upgrade is indexed as an exalt and as an enlightenment.
   if(k==='exalts'&&q.slot==='OverExalt'&&p.deepening_skills.some(t=>t.slot===q.slot&&t.name_zh===q.name_zh))continue;
   const i=q.max_level?talentMax?q.max_level:1:Math.min(level,q.effects.length);
   const keys=(q.keywords||[]).map(t=>t.label+(t.value!=null?' '+t.value:'')).join('、');
   const rule=q.card_image_variants?.[q.variation]?.rule_id;
   if(rule&&!lines.includes(lookup(rule).summary))lines.push(lookup(rule).summary);
   lines.push([q.potency_label,q.slot?.startsWith('E')&&q.potency_label?'':q.slot_label||q.family==='passive'&&'天赋',titleOf(q),q.cost!=null?q.cost+' '+q.cost_unit:'',keys,q.effects.length>1?'Lv.'+i:'',q.effects[i-1]].filter(Boolean).join(' · '))
   for(const c of q.conditions||[])lines.push(c.condition+' · '+c.effect)
  }
  const image=lookup(r.details.dimensional_image_id);
  if(image)lines.push(image.name+'　'+gearText(image.details.variants[0]));
  lines.push('关联命轮　'+linked(r,'wheel').map(x=>x.name).join('、'),r.sources.find(s=>s.url.includes('skeydb.com'))?.url||r.sources[0].url);
  return lines.join('\n')
 }
 return r.name+'\n'+$('#chapter').innerText+'\n'+r.sources[0].url
}
function materialText(r){
 return r.name+'　上限 '+progress.from+' → '+progress.to+'　技能 '+progress.skillFrom+' → '+progress.skillTo+'　指令卡 × '+progress.cards+'　狂气爆发 × '+progress.exalt+'\n'+(budget(r).map(x=>x.name+' × '+x.quantity).join('\n')||'无消耗')+'\n'+experienceText(r)
}
function skillDetail(id,variation=derivedVariation){
 const p=pve(active),alt=active.details.forms?.alternatives[0];
 const rows=form&&alt?[...alt.skillGroups,...alt.upgradeGroups].flatMap(g=>g.entries):pveSections.flatMap(g=>p[g]||[]);
 const base=rows.find(x=>x.id===id)||p.talents.find(x=>x.form_effects&&x.id===id);
 if(!base)return;
 const q=cardVersion(base,variation);
 const args=Object.entries(q.effect_args||{}).filter(([,x])=>x.substatBonus);
 const details=q.form_effects?`<div class="power-body" data-shape="${Number(form)}">${powerBody(q,Number(form),0,true)}</div>`:q.effects.map((v,i)=>`<div><strong>${q.effects.length>1?'Lv.'+(i+1):'效果'}</strong><div class="effect">${skillText(q,v)}</div></div>`).join('');
 const upgrades=q.upgrade?.effects;
 const ups=upgrades?upgrades.map((v,i)=>`<div><strong>Lv.${i+1}</strong><div class="effect">${referenceText(q.upgrade,v)}</div></div>`).join(''):(q.upgrades||[]).map(x=>{
  const found=[...p.enlightens,...p.deepening_skills].find(y=>y.id===x.upgraderId);
  return found?`<div><strong>${esc(titleOf(found))}</strong><p>${skillText(found,found.effects[Math.min(level,found.effects.length)-1])}</p></div>`:''
 }).join('');
 const face=cardFace(q,q.card_label||skillLabels[q.slot]);
 popup(titleOf(q),`<div class="skill-intro">${face}<p class="hint">${esc(q.name_en)}　${esc([q.potency_label,q.slot?.startsWith('E')&&q.potency_label?'':q.slot_label].filter(Boolean).join(' · '))}　${q.cost!=null?esc(q.cost+' '+q.cost_unit):''}</p></div>${q.keywords?.length?'<div class="kw-chips">'+keywordChips(q)+'</div>':''}${q.form_effects?details:'<div class="bill levels">'+details+'</div>'}
 ${variationRule(q)}${conditionRows(q)}${ups?subHead(q.upgrade?.name_zh||'强化效果')+'<div class="bill">'+ups+'</div>':''}
 ${args.length?`<p class="hint">属性加成　${args.map(([k,a])=>bonusReference(a.substatBonus)).join('、')}</p>`:''}
 ${talentCost(q)}
 ${q.flavor?`<details class="lore"><summary>卡牌故事</summary><p>${esc(q.flavor)}</p></details>`:''}
 <details class="lore"><summary>英文对照</summary><p>${esc(resolveEn(q.description_en,q.effect_args,q.max_level?(talentMax?q.max_level:1):level))}</p></details>
 ${link(q.source_url,'SKeyDB')}`,'wide')
}
let comparedId='';
function comparePopup(id){
 const a=active,rows=records.filter(r=>r.type===a.type&&r.id!==a.id);
 const b=rows.find(x=>x.id===id)||rows.find(r=>r.id===comparedId)||rows.find(r=>r.realm===a.realm&&r.rarity===a.rarity)||rows[0];
 comparedId=b.id;
 const one=r=>`<section>${tiny(r)}${r.type==='wheel'?`<h4>${r.details.enhancement.upgradable===false?'纪念命轮':rankLabel(rank)} · ${esc(r.details.main_stat)} +${esc(wheelLevel(r).main_stat)}</h4><p class="effect">${referenceText(r.details,wheelLevel(r).effect,wheelLevel(r).effect_rank)}</p>${r.details.derived_cards?compareWheelCards(r):''}`:
 `${summaryStats(r)}<dl class="datum-grid">${Object.entries(statAt(r).substats).map(([k,v])=>panel(statNames[k],num(v)+pve(r).stats.substat_units[k])).join('')}</dl>${[pve(r).exalts[0],...pve(r).cards.slice(2)].map(q=>`<h4>${esc(titleOf(q))}</h4><p class="effect">${skillText(q,q.effects[Math.min(level,q.effects.length)-1])}</p>`).join('')}`}</section>`;
 popup(types[a.type]+'对比',`<div class="compare-head">${choice('comparison','选择对比对象',rows.map(r=>[r.id,r.name]),b.id)}<small>${a.type==='wheel'?'':'角色 Lv.'+attrLevel+' · 技能 Lv.'+level+' · '+(defaultBonus?'默认加成':'零加成')}</small></div><div class="compare">${one(a)}${one(b)}</div>`,'wide')
}
function showReferences(r){
 const refs=new Map();
 if(r.details.map_encounters)refs.set('青灯不弈 · 关卡地图',r.details.map_encounters.source_url);
 for(const {url} of r.sources){
  const site=new URL(url).hostname.replace(/^www\./,'');
  const name={'morimens.huijiwiki.com':'忘却前夜中文维基','skeydb.com':'SKeyDB','kaiden.gg':'Kaiden.gg','store.steampowered.com':'忘却前夜 · Steam','steamcommunity.com':'Steam 社区'}[site];
  if(!name)continue;
  if(!refs.has(name)||decodeSafe(url).endsWith('/'+r.name))refs.set(name,url)
 }
 if(!refs.size&&r.sources.length)refs.set(r.sources[0].site,r.sources[0].url);
 popup('资料来源',`<div class="credit-links">${[...refs].map(([title,url])=>link(url,title)).join('')}</div>`)
}
function decodeSafe(url){try{return decodeURIComponent(url)}catch{return url}}
function changeRelicVersion(link){
 const item=active.details.variants.find(v=>v.id===link.dataset.relicVersion);
 if(!item||item.id===focusVariant)return;
 const opened=$('.relic-compare')?.open,english=$('#gear-effects .lore')?.open;
 const fromCompare=link.closest('.relic-compare');
 focusVariant=item.id;
 history.replaceState(null,'',link.hash);routeKey=location.hash;
 const name=displayName(active);
 document.title=name+' · 忘却前夜图鉴';
 $('.detail-heading').innerHTML=detailName(active);
 const art=$('.portrait .large-art');
 if(art){art.setAttribute('aria-label','放大'+name+'图片');$('img',art).alt=name}
 renderChapter();
 if(opened)$('.relic-compare').open=true;
 if(english)$('#gear-effects .lore').open=true;
 const choice=$('.relic-choices [aria-current=true]');
 choice.focus({preventScroll:true});
 if(fromCompare)choice.scrollIntoView({block:'nearest'})
}
function detailClick(el,event){
 const d=el.dataset,a=d.action,r=active;
 if(d.field){fieldClick(el);return}
 if(a==='zoom'&&!form&&r.details.illustration){gallery(r);return}
 if(d.relicVersion&&r.type==='relic'&&!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey){
  event.preventDefault();changeRelicVersion(el);return
 }
 if(d.face){
  const original=d.original==null?!!$('.face-large[aria-pressed=true]',modal):d.original==='true';
  const variation=d.variation??$('.face-variants [aria-pressed=true]',modal)?.dataset.variation??0;
  facePreview(d.face,original,Number(variation));return
 }
 if(d.jump){jumpDuel(d.jump);return}
 if(d.term){const t=lookup(d.term);if(t.type==='pvp_state'&&!modal.open){showDuelTerm(t);return}if(modal.open){const info=el.parentElement.querySelector('.term-note');if(info)info.remove();const tip=document.createElement('span');tip.className='term-note';tip.textContent=t.summary;el.parentElement.appendChild(tip);return}popup(t.name,`<p class="reading">${esc(t.summary)}</p>`);return}
 if(d.skill){skillDetail(d.skill,d.variation==null?derivedVariation:Number(d.variation));return}
 if(d.tab){
  switchTab(d.tab);
  history.replaceState(null,'',route(r)+'/'+(form?'theophany'+(d.tab==='theophany'?'':'/'+d.tab):d.tab));return
 }
 if(d.op){
  const n=Number(d.value);
  if(d.op==='level')level=n;
  if(d.op==='derivedVariation'){
   derivedVariation=n;
   if(derivativeTarget?.q.card_image_variants?.[n]?.game_skill_id){
    history.replaceState(null,'',route(r)+'/skills/'+derivativeTarget.q.card_image_variants[n].game_skill_id);
    routeKey=location.hash
   }
   renderChapter();
   $('#chapter [data-op="derivedVariation"][aria-pressed=true]').focus({preventScroll:true});
   return
  }
  if(d.op==='maxTalent')talentMax=!!n;
  if(d.op==='build')buildChoice=n;
  if(d.op==='account'){updateGear(accountLevel+n);return}
  if(d.op==='movie'){playGameVideo(n);return}
  if(d.op==='attr')attrLevel=n;
  if(d.op==='bonus')defaultBonus=!!n;
  if(d.op==='rank'){rank=n;syncWheelRank(r)}
  if(d.op==='form'){
   if(!!n===form)return;
   const keep=['talents','builds'].includes(currentTab)?currentTab:'';
   const tab=n?'theophany':keep||'skills';
   history.replaceState(null,'',route(r)+'/'+tab+(n&&keep?'/'+keep:''));renderDetail(r,tab,keep);return
  }
  renderChapter();return
 }
 switch(a){
  case 'prev':shiftRecord(-1);break;
  case 'next':shiftRecord(1);break;
  case 'game-video':playGameVideo(Number(d.index||0));break;
  case 'zoom':popup(displayName(r),`<img class="full-image" ${imageAttrs(artPath(r))} alt="${esc(displayName(r))}">`,'image-view');break;
  case 'motion':popup(r.name+' · 动作',r.animations.filter(a=>a.kind==='local').map(m=>`<h4>${esc(m.variant_label)}</h4>${/\.webm$|\.mp4$/i.test(m.path)?`<video controls loop muted src="${esc(m.path)}"></video>`:`<img ${imageAttrs(m.path)} alt="${esc(m.variant_label)}">`}`).join(''),'wide');break;
  case 'copy':copyText(dataForCopy(r));break;
  case 'copyBudget':copyText(materialText(r));break;
  case 'export':if(currentTab==='pvp'){const kit=linked(r,'pvp_kit')[0];saveJson(kit.name,kit)}else if(r.type==='relic')saveJson(displayName(r),relicExport(r));else saveJson(r.name,r);break;
  case 'compare':comparePopup();break;
  case 'sources':showReferences(currentTab==='pvp'?linked(r,'pvp_kit')[0]:r);break;
 }
}
function playGameVideo(index){
 const movies=window.MORIMENS_GAME_MOVIES?.[active.id]||[],item=movies[index];if(!item)return;
 popup(active.name+' · 游戏演出',`<div class="movie-head">${ctr('演出片段',movies.map((_,i)=>i),index,'movie',i=>movies[i].label)}</div><div class="movie-box"><video controls autoplay muted loop playsinline preload="auto" src="${esc(item.src)}"></video></div>`,'movie-view');
 const video=$('.movie-box video');
 video.addEventListener('error',()=>{if(video.parentElement)video.parentElement.innerHTML='<p class="reading">这段演出暂时无法播放。</p>'})
}
function detailInput(el){
 if(el.dataset.experience){updateExperience(el);return}
 if(el.dataset.scaling){duelInput(el);return}
 if(el.id==='gear-level'){updateGear(Number(el.value));return}
 if(el.id==='refine'){rank=Number(el.value);
  const l=active.details.enhancement.levels[rank];
  $('.wheel-stat b').textContent='+'+l.main_stat;$('.wheel-effect .effect').innerHTML=referenceText(active.details,l.effect,l.effect_rank);
  const cards=$('.wheel-cards');
  if(cards&&$('.wc-tier',cards).textContent!=='E'+l.effect_rank)cards.outerHTML=wheelCards(active,l.effect_rank);
  $$('.rank-row').forEach((row,i)=>{row.dataset.selected=String(i===l.effect_rank);$('.rank-choice',row).setAttribute('aria-pressed',String(i===l.effect_rank))});
  $$('.seg [data-op="rank"]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.value===l.effect_rank)));
  $('.wheel-stat small').textContent=$('.range-head span').textContent=rankLabel(rank)}
}
function detailChange(el){
 if(el.dataset.experience){updateExperience(el,true);return}
 if(el.id==='refine'){syncWheelRank(active);renderChapter();$('#refine').focus({preventScroll:true})}
 if(el.id==='comparison')comparePopup(el.value);
 if(el.id.startsWith('budget-')){
  const k=el.id.slice(7);progress[k]=Number(el.value);
  for(const [low,high] of [['from','to'],['skillFrom','skillTo']])if(progress[low]>progress[high])progress[k===low?high:low]=progress[k];
  renderChapter()
 }
}

const movieReel=Object.entries(window.MORIMENS_GAME_MOVIES||{}).flatMap(([id,items])=>
 items.map(item=>({...item,actor:lookup(id)}))).filter(item=>item.actor);
function openReel(index=0){
 if(!movieReel.length)return;
 index=(index+movieReel.length)%movieReel.length;
 const item=movieReel[index];
 const option=choice('movie-choice','选择演出',movieReel.map((m,i)=>[String(i),m.actor.name+' · '+m.label]),String(index));
 const step=(offset,title,glyph)=>`<button class="btn" aria-label="${title}" data-reel="${index+offset}">${icon(glyph,18)}</button>`;
 popup('演出集',`<div class="reel-controls">${step(-1,'上一段','left')}${option}${step(1,'下一段','right')}<small>${index+1} / ${movieReel.length}</small></div><div class="movie-box"><video controls autoplay muted loop playsinline preload="auto" aria-label="${esc(item.actor.name+' · '+item.label)}" src="${esc(item.src)}"></video></div><div class="reel-foot"><a href="${route(item.actor)}">${esc(item.actor.name)} ${icon('right',14)}</a><a download="${esc(item.actor.name+'-'+item.label+'.mp4')}" href="${esc(item.src)}">${icon('download',15)}保存片段</a></div>`,'movie-view reel');
 $('#movie-choice').onchange=e=>{e.stopPropagation();openReel(Number(e.target.value));$('#movie-choice').focus()};
 $('.movie-box video').onerror=e=>{if(e.target.isConnected)e.target.parentElement.innerHTML='<p class="reading">这段演出暂时无法播放。</p>'}
}
