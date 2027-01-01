"use strict";
const collections=['character','wheel','book','pvp','star'];
const extraTypes=['glossary','covenant','orison','posse','relic','card','mode',...duelTypes,'enemy'].filter(t=>records.some(r=>r.type===t));
const browses=Object.fromEntries(collections.map(t=>[t,initial(t)]));
function initial(t){return {word:'',realm:'',rarity:'',role:'',order:'default',category:t==='pvp'?'pvp_kit':'',parts:{},layout:prefs.read('view-'+t,'grid'),limit:48}}
let screen='character',active=null,listing=[],context='character',routeKey='',lastY=0;
const searchCache=new Map();
const browseY=new Map(),detailContexts=new Map();
for(const r of records){
 const d=r.details,p=d.pve_profile;
 const pieces=[r.name,...r.aliases,d.name_en,...r.related_ids.filter(id=>/^(character|posse|relic|wheel):/.test(id)).flatMap(id=>{const item=lookup(id);return item?[item.name,...item.aliases]:[]}),...(d.pinyin||[]),r.realm,r.rarity,r.role,d.main_stat,d.availability,r.summary,...(d.owner||[]),...(d.traits||[]),...(d.search_tags||[]),d.game_id];
 pieces.push(...fieldWords(r));
 if(d.sprite_viewer)pieces.push(...(d.sprite_viewer.actions||[]),...(d.sprite_viewer.alternate?.actions||[]),...(d.local_video||[]).map(v=>v.label));
 if(p)for(const g of pveSections)for(const q of p[g]||[])pieces.push(...skillTerms(q),q.potency_id,q.talent_group_id,q.description,
  ...modifierTerms(q),...(q.conditions||[]).flatMap(c=>[c.condition,c.effect]),...(q.keywords||[]).map(k=>k.label));
 if(d.forms)for(const f of d.forms.alternatives)for(const g of [...f.skillGroups,...f.upgradeGroups])for(const q of g.entries)pieces.push(f.name_zh,f.name,q.name_zh,q.name_en,q.title,q.description,q.game_skill_id,...modifierTerms(q),...(q.aliases||[]),...(q.keywords||[]).map(k=>k.label));
 for(const card of duelCards(r))pieces.push(...duelWords(card));
 if(isDuel(r.type))pieces.push('相位对弈',d.topic,...(d.owner_ids||[]).map(id=>lookup(id)?.name));
 pieces.push(d.traphase_role_en,d.classification_zh,d.realm_label,d.acquisition_group,...(d.categories_zh||[]));
 if(d.map_encounters)pieces.push(...d.map_encounters.descriptions);
 if(r.type==='wheel')for(const q of d.derived_cards||[])pieces.push(q.name,...q.game_ids,...q.effects,...q.keywords.map(t=>t.label));
 if(r.type==='glossary')pieces.push(...(d.conditions||[]).flatMap(c=>[c.condition,c.effect]),...(d.rank_effects||[]));
 if(d.enhancement)for(const z of d.enhancement.levels.slice(0,4))pieces.push(z.effect);
 for(const b of d.builds||[])pieces.push(b.name,...b.main_stats,...[...b.covenants,...b.wheels.flatMap(g=>g.ids)].flatMap(id=>[lookup(id).name,...lookup(id).aliases]));
 for(const ref of d.recommended_for||[])pieces.push(lookup(ref.character_id).name);
 if(d.variants)for(const z of d.variants)pieces.push(z.label,z.tier,z.tier_zh,z.rarity,z.effect,z.name_zh,z.group_zh,...(z.acquisition_modes||[]));
 for(const name of d.owner||[])pieces.push(...(actorsByName.get(name)?.details.pinyin||[]));
 if(r.type==='relic')for(const g of d.sets||[])pieces.push(g.name+'套装',g.name_en,...g.bonuses.map(b=>b.pieces+'件 '+b.effect));
 if(d.description_en)pieces.push(d.description_en);
 searchCache.set(r.id,pieces.map(fold).join(' '));
}
const subtitles={character:'AWAKENERS',wheel:'WHEELS OF DESTINY',star:'FAVORITES',book:'ARCHIVES',pvp:'TRAPHASE',map:'STAGE ATLAS'};
function nav(){
 const current=active?(['character','wheel'].includes(active.type)?active.type:archiveOf(active.type)):screen;
 $('#nav').innerHTML=['character','wheel','map','book','pvp'].map(t=>`<a href="#${t}" ${current===t?'aria-current="page"':''}>${icon(t,19)}${types[t]}</a>`).join('');
 $('#utilities').innerHTML=`<a href="#star" aria-label="我的收藏" title="我的收藏" ${current==='star'?'aria-current="page"':''}>${icon('star',19)}<span>我的收藏</span></a><i></i><button data-action="info" title="图鉴指南" aria-label="图鉴指南">${icon('info',20)}</button>`;
}
function hero(type,word,placeholder){
 return `<div class="hero"><div>${labelLine(subtitles[type])}<div class="title-row"><h1>${types[type]}${['character','wheel'].includes(type)?'图鉴':''}</h1><span class="count" id="count" aria-live="polite"></span>${type==='character'&&movieReel.length?btn('reel','演出集','play','reel-open'):type==='pvp'?btn('arena','对弈手册','book','reel-open'):''}</div></div><div class="search-box">${icon('search',21)}<input id="search" type="search" aria-label="搜索${types[type]}" autocomplete="off" spellcheck="false" placeholder="${esc(placeholder)}" value="${esc(word)}"><button id="clear" data-action="clear" aria-label="清空搜索" ${word?'':'hidden'}>${icon('clear')}</button><kbd ${word?'hidden':''}>/</kbd></div></div>`
}
function renderBrowse(t){
 const v=browses[t];
 main.innerHTML=`<div class="wrap browse">${hero(t,v.word,{character:'搜索唤醒体、卡牌或技能效果',wheel:'搜索命轮、关联角色或效果',book:'搜索名称、角色或效果',pvp:'搜索角色、卡名或效果',star:'在收藏中搜索'}[t])}<section class="toolbar" id="filters" aria-label="筛选和排序"></section>${isArchive(t)?'<div id="book-tools"></div>':''}<div id="results"></div><div id="more"></div></div>`;
 renderFilters();renderResults();
}
function renderFilters(){
 const t=screen,v=browses[t],isC=t==='character',isW=t==='wheel';
 const facet=(field,val,label,ico='')=>`<button class="facet" data-filter="${field}" data-val="${val}" aria-pressed="${v[field]===val||t==='book'&&val==='all'&&!v.category}">${ico}${esc(label)}</button>`;
 const realmsNav=`<div class="facet-row">${['',...Object.keys(realms),...(isW?['其他']:[])].map(s=>facet('realm',s,s||'全部',sigil(s))).join('')}</div>`;
 if(t==='pvp'){
  $('#filters').innerHTML=duelNav(v)+libraryBar(v);
  $('#search').placeholder=duelLabels[v.category].placeholder;
  return
 }
 const navs=t==='book'?['all',...bookTypes]:['','character','wheel','other'];
 const typNav=`<div class="facet-row">${navs.map(s=>facet('category',s,types[s]||(s?'其他':'全部'),t==='book'?icon(s||'all',16):'')).join('')}</div>`;
 if(t==='book'){
  $('#filters').innerHTML=isDirectory(v)?libraryDirectory():typNav+libraryBar(v);
  $('#search').placeholder=({relic:'搜索造物名称、类型或效果',posse:'搜索钥令名称、归属角色或效果',enemy:'搜索怪物、招式或意图',covenant:'搜索密契、部位或属性'})[v.category]||'搜索名称、角色或效果';
  return
 }
 const group=(id,label,options)=>choice(id,label,[['',label],...options],v[id]);
 const roles=isC?['伤害型','辅助型','防御型']:[...new Set(records.filter(r=>r.type==='wheel').map(r=>r.details.main_stat))];
 const orders=[['default',isC?'登场时间':isW?'图鉴顺序':'默认顺序'],['name','名称排序'],...(isC||isW||t==='star'||!v.category||v.category==='relic'?[['rarity','稀有度优先']]:v.category==='pvp_kit'?[['hp','生命值从高到低']]:[]),...(isC?[['attack','攻击从高到低'],['defense','防御从高到低'],['constitution','体质从高到低']]:[])];
 $('#filters').innerHTML=`${isC||isW?realmsNav:typNav}<div class="tools">${isC||isW?group('rarity','稀有度',isC?['本源','SSR','SR']:['SSR','SR','R','N'])+group('role',isC?'定位':'主属性',roles):''}${choice('order','排序',orders,v.order,icon('sort',16))}
 <div class="view-toggle">${['grid','list'].map((mode,i)=>`<button data-layout="${mode}" aria-label="${['网格视图','列表视图'][i]}" aria-pressed="${mode===v.layout}">${icon(mode,18)}</button>`).join('')}</div></div>`;
}
function filtered(t){
 const v=browses[t],terms=v.word.split(/\s+/).map(fold).filter(Boolean),needle=fold(v.word);
 if(t==='book'&&isDirectory(v))return [];
 const archive=isArchive(t),combined=t==='book'&&allBooks(v.category);
 const pool=combined?(terms.length?librarySearchRows:bookEntries):archive?libraryPools.get(v.category)||[]:records;
 const inSection=r=>archive||t===r.type||t==='star'&&favorites.has(r.id)&&(!v.category||r.type===v.category||v.category==='other'&&extraTypes.includes(r.type));
 let rows=pool.filter(r=>inSection(r)
  &&(!v.realm||v.realm===baseRealm(r))&&(!v.rarity||v.rarity===r.rarity)&&(!v.role||v.role===(r.type==='wheel'?r.details.main_stat:r.role))
  &&(!archive||selectedVersion(r,v.parts))&&terms.every(w=>(r.variantText||searchCache.get(r.id)).includes(w)));
 if(v.category==='relic'||combined&&terms.length)rows=groupVersionResults(rows,needle);
 const rank=r=>['本源','SSR','SR','R','N',null].indexOf(r.rarity||null);
 const score=r=>{
  if(!needle)return 0;
  if(fold(r.name)===needle)return 4;
  if(fold(r.name).includes(needle))return 3;
  if([...r.aliases,...(r.details.pinyin||[])].some(a=>fold(a).includes(needle)))return 2;
  return r.type==='character'&&findDerivative(r,needle)?1:0
 };
 const stat=r=>v.order==='cost'?-r.details.traphase_cards[0].cost:v.order==='hp'?r.details.traphase_hp:r.details.pve_profile?.stats.level_snapshots.find(v=>v.level===60).community_default_primary[v.order]||0;
 rows.sort((a,b)=>score(b)-score(a)||(v.order==='name'?a.name.localeCompare(b.name,'zh-CN'):v.order==='rarity'?rank(a)-rank(b):v.order!=='default'?stat(b)-stat(a):0)||
 (t==='character'?(b.details.release_date||'').localeCompare(a.details.release_date||'')||b.id.localeCompare(a.id):t==='wheel'?rank(a)-rank(b)||b.id.localeCompare(a.id):combined?bookTypes.indexOf(a.type)-bookTypes.indexOf(b.type):0));
 return rows;
}
function resultRoute(r){
 if(isDuel(r.type))return duelHref(r,duelMatch(r,browses[screen]?.word||''));
 const base=route(r),alt=r.details.forms?.alternatives[0],word=fold(browses[screen]?.word);
 const hit=fieldMatch(r,word);
 if(hit)return hit;
 if(r.picked)return base+'/'+r.picked.variant.id;
 if(screen==='book'&&Object.values(browses.book.parts).some(Boolean)){
  const variant=selectedVersion(r,browses.book.parts)?.variant;
  if(variant)return base+'/'+variant.id
 }
 if(word&&r.type==='character'&&['talents','enlightens','deepening_skills'].some(key=>pve(r)[key].some(q=>fold(q.name_zh)===word)))return base+'/talents';
 if(!word||!alt)return base;
 const matches=s=>fold(s).includes(word);
 if(word==='诞临'||matches(alt.name_zh)&&!matches(r.name)||matches(alt.name)&&!matches(r.details.name_en))return base+'/theophany';
 if(pveSections.some(key=>r.details.pve_profile[key]?.some(q=>skillTerms(q).some(matches))))return base;
 const groupMatch=g=>g.entries.some(q=>matches(q.name_zh)||matches(q.name_en)||q.aliases?.some(matches)||String(q.game_skill_id)===word);
 if(alt.skillGroups.some(groupMatch))return base+'/theophany';
 if(alt.upgradeGroups.some(groupMatch))return base+'/theophany/talents';
 return base
}
function card(r,mode){
 if(extraTypes.includes(r.type))return libraryRow(r);
 const d=r.details,hero=r.type==='character',wheel=r.type==='wheel';
 const picture=mode==='list'&&hero?d.portrait:r.image?.path,realm=baseRealm(r);
 const tag=hero?r.role:wheel?d.main_stat:r.role||types[r.type];
 const subtitle=[r.realm==='无'?'':r.realm,tag].filter(Boolean).join(' · ');
 if(mode==='list'||!hero&&!wheel){
  const details=hero?d.pve_profile.stats.level_snapshots.find(v=>v.level===60).community_default_primary:null;
  return `<article class="row-card ${r.type}"><a href="${resultRoute(r)}"><div class="row-art">${picture?`<img loading="lazy" alt="" ${imageAttrs(picture)}>`:icon('book',25)}</div><div class="row-title"><h3>${esc(r.name)}</h3><small>${esc(d.name_en!==r.name&&d.name_en?d.name_en:types[r.type])}</small></div><div class="row-label">${r.rarity?`<strong>${esc(r.rarity)}</strong>`:''}${esc(subtitle)}</div>${details?`<div class="row-stats">${['constitution','attack','defense'].map((k,i)=>`<span title="Lv.60 ${['体质','攻击','防御'][i]}">${icon(['heart','attack','shield'][i],16)} ${num(details[k])}</span>`).join('')}</div>`:`<p>${esc(r.summary||d.description_en||d.owner?.join(' / ')||'')}</p>`}${icon('right',18)}</a>${starBtn(r)}</article>`;
 }
 return `<article class="card ${r.type} ${r.rarity==='本源'?'origin':''}">
 <a href="${resultRoute(r)}" aria-label="查看${esc(r.name)}"><img class="cover" loading="lazy" ${imageAttrs(picture)} alt=""><div class="veil"></div><span class="frame"></span><span class="rank">${esc(r.rarity)}</span>
 <div class="caption"><h3>${esc(r.name)}</h3><div class="desc">${sigil(realm)}<span>${esc(r.realm)}</span><i></i><span>${esc(tag)}</span></div></div></a>${starBtn(r)}</article>`
}
function renderResults(){
 const t=screen,v=browses[t];listing=filtered(t);
 const shown=['character','wheel'].includes(t)?listing:listing.slice(0,v.limit);
 $('#count').textContent=t==='book'&&isDirectory(v)?directoryItems.length+' 类':listing.length+(t==='character'?' 名':' '+archiveUnit(v.category));
 if(isArchive(t)){closePeek();libraryResults(v);return}
 const reset=v.word||v.realm||v.role||v.rarity||v.order!=='default'||v.category;
 $('#results').innerHTML=listing.length?`<div class="results ${v.layout} ${t}">${shown.map(r=>card(r,v.layout)).join('')}</div>`:
 `<div class="empty">${icon(t==='star'?'star':'search',34)}<h2>${t==='star'&&!favorites.size?'还没有收藏':'没有符合条件的档案'}</h2><p>${t==='star'&&!favorites.size?'点击档案右上角的星标，随时回来查阅。':'试试名称、别名或更短的关键词。'}</p>${reset?btn('reset','清空筛选','reset'):'<a class="btn" href="#character">浏览唤醒体</a>'}</div>`;
 $('#more').innerHTML=shown.length<listing.length?btn('more','显示更多  ·  '+shown.length+' / '+listing.length,'down'):'';
 $('#clear').hidden=!v.word;$('.search-box kbd').hidden=!!v.word;
 if(reset&&listing.length)$('#more').innerHTML+=btn('reset','重置筛选','reset','quiet');
}
function navigate(){
 closeTheater(false);
 if(modal.open)closePopup();
 const parts=location.hash.slice(1).split('/');
 const [key,params]=parts[0].split('?');
 const t=key==='pvp'?'pvp_kit':Object.hasOwn(types,key)?key:'character';
 const prev=active;
 const oldScreen=screen;
 let segment=parts[1]||'';try{segment=decodeURIComponent(segment)}catch{segment=''}
 disposeMoviePreview();
 active=lookup(t+':'+segment)||null;
 if(t==='map')active=null;
 if(!active?.details.realm_rules)realmReturn=null;
 else if(prev?.type==='character')realmReturn={name:prev.name,href:route(prev)+'/'+(form?'theophany/':'')+currentTab};
 else if(!prev?.details.realm_rules)realmReturn=null;
 if(!prev&&collections.includes(oldScreen))browseY.set(oldScreen,window.scrollY);
 if(!prev&&active){context=oldScreen;lastY=window.scrollY}
 screen=active?t:(t==='map'||collections.includes(t)?t:archiveOf(t));
 if(active&&(!listing.some(r=>r.id===active.id)||oldScreen==='map')){
  const known=detailContexts.get(active.id);
  // A card can lead to a rule, then back into a different category in the same archive.
  if(known?.view)browses[known.scope]=known.view;
  const restored=known&&filtered(known.scope).some(r=>r.id===active.id);
  context=restored?known.scope:collections.includes(t)?t:archiveOf(t);
  if(isArchive(context)&&!restored&&(browses[context].category!==t||!filtered(context).some(r=>r.id===active.id))){
   browses[context]={...initial(context),category:t};browseY.delete(context)
  }
  listing=filtered(context);lastY=restored?known.y:browseY.get(context)||0;
  if(!listing.some(r=>r.id===active.id)){
   listing=records.filter(r=>r.type===t);lastY=0
  }
 }
 if(active){
  const view=isArchive(context)?browses[context]:null;
  if(view){
   const index=listing.findIndex(r=>r.id===active.id);
   const page=Math.floor(index/libraryPageSize)+1;
   if(page>0&&page!==(view.page||1)){view.page=page;lastY=0}
  }
  detailContexts.set(active.id,{scope:context,y:lastY,view:view&&{...view,parts:{...view.parts}}})
 }
 if(isArchive(screen)){
  if(prev&&location.hash!==libraryAddress(browses[screen]))lastY=0;
  readLibraryAddress(t,params)
 }
 document.title=(active?.name||types[screen])+' · 忘却前夜图鉴';
 nav();document.body.className=active?'detail-screen'+(isDuel(t)?' duel-detail':''):(screen==='pvp'?'book-screen pvp-screen':screen+'-screen');
 if(active){
  if(active.type==='wheel')readWheelRank(active,parts[2],parts[3]);
  renderDetail(active,parts[2],parts[3])
 }
 else if(screen==='map')renderMap(parts[1]);
 else renderBrowse(screen);
 window.scrollTo(0,prev&&!active&&screen===context?lastY:0);
 fieldFocus();
 if(active?.type==='character'&&parts[2]==='skills'&&parts[3])focusDerivative();
 if(active?.type==='wheel'&&parts[2])wheelRouteFocus(active,parts[2]);
 if(active&&isDuel(t)&&/^skill-\d+$/.test(parts[2]))jumpDuel(parts[2].slice(6),false);
 routeKey=location.hash;
}
function backAddress(){
 return isArchive(context)?libraryAddress(browses[context]):'#'+context
}
function shiftRecord(delta){
 const i=entryIndex(active),target=listing[i+delta];
 if(!target)return;
 const variant=target.picked?.variant||(context==='book'&&Object.values(browses.book.parts).some(Boolean)&&selectedVersion(target,browses.book.parts)?.variant);
 location.hash=route(target)+(variant?'/'+variant.id:target.type===active.type&&currentTab?'/'+currentTab:'');
}
function starChange(id){
 favorites.has(id)?favorites.delete(id):favorites.add(id);
 const saved=prefs.write('favorites',[...favorites]);
 $$('[data-star]').filter(b=>b.dataset.star===id).forEach(b=>b.outerHTML=starBtn(lookup(id),b.classList.contains('btn')));
 if(!active&&screen==='star')renderResults();
 toast(saved?favorites.has(id)?'已加入收藏':'已取消收藏':'当前浏览器仅支持本次收藏')
}
document.addEventListener('click',event=>{
 const el=event.target.closest('button,a');if(!el)return;
 const d=el.dataset,a=d.action;
 if(modal.open&&el.matches('.kw-source')&&el.hash===location.hash){closePopup();return}
 if(d.reference){showReference(el);return}
 if(d.refVariation!=null){switchReferenceFace(Number(d.refVariation));return}
 if(d.refBack!=null){backReference();return}
 if(d.star){starChange(d.star);return}
 if(a==='info'){info();return}
 if(a==='arena'){openArenaGuide();return}
 if(a==='reel'||d.reel!=null){openReel(Number(d.reel||0));return}
 if(a==='close'){closePopup();return}
 if(a==='top'){window.scrollTo({top:0,behavior:'smooth'});return}
 if(el.matches('a')&&el.hash&&el.hash===location.hash&&!active&&screen!=='map'){window.scrollTo(0,0);return}
 if(active){detailClick(el,event);return}
 if(screen==='map'){mapClick(el,event);return}
 const v=browses[screen];
 if(!v)return;
 if(isArchive(screen)&&libraryClick(el,v))return;
 if(d.filter){if(d.filter==='category'&&d.val!==v.category){v.parts={};v.order='default'}v[d.filter]=d.val;v.limit=48;renderFilters();renderResults()}
 if(d.layout){v.layout=d.layout;prefs.write('view-'+screen,d.layout);renderFilters();renderResults()}
 if(a==='clear'){$('#search').value=v.word='';v.page=1;renderResults();$('#search').focus()}
 if(a==='more'){v.limit+=48;renderResults()}
 if(a==='reset'){browses[screen]=initial(screen);renderBrowse(screen);window.scrollTo(0,0)}
});
document.addEventListener('input',event=>{
 const el=event.target;
 if(active){detailInput(el);return}
 if(screen==='map'){mapInput(el);return}
 if(el.id==='search'){const v=browses[screen];v.word=el.value;v.limit=48;v.page=1;renderResults()}
});
document.addEventListener('change',event=>{
 const el=event.target;
 if(active){detailChange(el);return}
 if(screen==='map'){mapChange(el);return}
 if(el.tagName==='SELECT'){const v=browses[screen];v[el.id]=el.value;v.limit=48;renderFilters();renderResults();document.getElementById(el.id)?.focus({preventScroll:true})}
});
document.addEventListener('keydown',e=>{
 if(e.isComposing||e.altKey||e.metaKey||e.ctrlKey)return;
 if(modal.open){
  if(modal.classList.contains('art-gallery')&&['ArrowLeft','ArrowRight'].includes(e.key)){
   const nav=$$('.gallery-step',modal);
   if(nav.length){e.preventDefault();nav[e.key==='ArrowLeft'?0:1].click()}
  }
  if(modal.classList.contains('face-view')&&['ArrowLeft','ArrowRight'].includes(e.key)){
   e.preventDefault();$('.face-pager button:'+(e.key==='ArrowLeft'?'first':'last')+'-child',modal)?.click()
  }
  if(e.target.id==='node-search'&&e.key==='Enter'){e.preventDefault();$('#node-results [data-locate]')?.click()}
  return
 }
 if(e.target.matches('textarea,input,select')){
  if(e.target.id==='search'&&e.key==='Enter'){e.preventDefault();if(screen==='map')openMapFirst();else if(!listing.length)$('#results .duel-cross')?.click();else if(listing[0])location.hash=resultRoute(listing[isArchive(screen)?(browses[screen].page-1)*libraryPageSize:0])}
  if(e.key==='Escape'){e.preventDefault();if(e.target.id==='search'&&e.target.value)$('#clear').click();else e.target.blur()}
  return
 }
 if(e.key==='/'&&$('#search')){e.preventDefault();$('#search').focus()}
 if(active&&e.key==='Escape')location.hash=backAddress();
 if(!active&&screen==='book'&&e.key==='Escape')closePeek();
 if(active&&['ArrowLeft','ArrowRight'].includes(e.key))shiftRecord(e.key==='ArrowLeft'?-1:1)
});
$('#toTop').innerHTML=icon('up');$('#toTop').dataset.action='top';
window.addEventListener('scroll',()=>{$('#toTop').hidden=window.scrollY<550;if(isArchive(screen))updatePinnedTools()},{passive:true});
history.scrollRestoration='manual';
window.addEventListener('hashchange',navigate);navigate();
