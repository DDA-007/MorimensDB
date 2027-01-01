"use strict";
const db = window.MORIMENS_CATALOG, records = db.records, byId = new Map(records.map(r => [r.id, r]));
const $ = (s,root=document)=>root.querySelector(s);
const $$ = (s,root=document)=>Array.from(root.querySelectorAll(s));
const main=$('#main'),modal=$('#modal');
const esc = value=>String(value??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const fold = v=>String(v??'').normalize('NFKC').toLowerCase().replaceAll('晦暝','晦瞑').replace(/[\p{P}\p{Z}\s]/gu,'');
const num=v=>v==null?'—':Number(v).toLocaleString('zh-CN',{maximumFractionDigits:3});
const icons={
 character:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2c0-3 3-5 8-5s8 2 8 5v2M2 8h2m16 0h2M4 2l1.5 1.5M20 2l-1.5 1.5"/>',
 wheel:'<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><path d="M12 1v6m0 10v6M1 12h6m10 0h6M4 4l2 2m12 12 2 2M20 4l-2 2M6 18l-2 2M12 9.5l1.5 2.5-1.5 2.5-1.5-2.5z"/>',
 map:'<path d="m2 5 6-2 8 3 6-2v15l-6 2-8-3-6 2zM8 3v15m8-12v15"/>',
 book:'<path d="M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5Q17 3 12 6v15M5 9l4 1m-4 3 4 1m6-4 4-1m-4 5 4-1"/>',
 star:'<path d="m12 2 3.1 6.4 7 1-5 5 1.2 7L12 18l-6.3 3.4 1.2-7-5-5 7-1z"/>',
 info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v.2"/>',
 search:'<circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/>',
 clear:'<path d="M5 5l14 14M19 5 5 19"/>',
 grid:'<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/>',
 list:'<path d="M3 5h2m4 0h12M3 12h2m4 0h12M3 19h2m4 0h12"/>',
 all:'<path d="m12 1 5 6-5 5-5-5zM1 12l6-5 5 5-5 5zm11 0 5-5 6 5-6 5zm0 0 5 5-5 6-5-6z"/>',
 down:'<path d="m6 9 6 6 6-6"/>',sort:'<path d="M5 3v18m-3-4 3 4 3-4M11 6h10m-10 6h7m-7 6h4"/>',
 right:'<path d="m9 5 7 7-7 7"/>',left:'<path d="m15 5-7 7 7 7"/>',up:'<path d="m5 12 7-7 7 7M12 5v15"/>',
 back:'<path d="M21 12H3m7-7-7 7 7 7"/>',next:'<path d="M3 12h18m-7-7 7 7-7 7"/>',
 copy:'<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 5V3H3v13h2"/>',
 compare:'<path d="M3 8h17l-4-4M21 16H4l4 4"/>',
 download:'<path d="M3 16v5h18v-5M12 3v13m-5-5 5 5 5-5"/>',
 reset:'<path d="M3 12a9 9 0 1 0 3-6.7L3 8m0-6v6h6"/>',
 link:'<path d="M13 3h8v8M21 3 10 14m0-9H4v15h15v-6"/>',
 zoom:'<path d="M3 8V3h5m8 0h5v5m0 8v5h-5M8 21H3v-5"/>',
 shield:'<path d="M12 2 3 6v6q1 6 9 10 8-4 9-10V6ZM12 6v12"/>',
 attack:'<path d="m20 3-6 2-9 12 2 2 12-10ZM3 13l8 8m-8 0 3-3"/>',
 heart:'<path d="M12 21C-6 9 6-2 12 7c6-9 18 2 0 14Z"/>',
 play:'<path d="M6 3v18l15-9z"/>',pin:'<path d="M12 22S4 13 4 9a8 8 0 0 1 16 0c0 4-8 13-8 13Z"/><circle cx="12" cy="9" r="2.5"/>',
 plus:'<path d="M4 12h16M12 4v16"/>',minus:'<path d="M4 12h16"/>',check:'<path d="m4 12 5 5 11-11"/>',
 eye:'<path d="M1 12q11-16 22 0-11 16-22 0Z"/><circle cx="12" cy="12" r="3.5"/>',
 cards:'<rect x="4" y="4" width="12" height="17" rx="1"/><path d="m16 6 5 1-3 13M10 9l2 3-2 3-2-3z"/>'
};
function icon(name,size=18){return '<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" class="ic" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.65" aria-hidden="true">'+(icons[name]||icons.all)+'</svg>'}
const types={character:'唤醒体',wheel:'命轮',map:'关卡地图',book:'资料库',all:'全部资料',star:'我的收藏',glossary:'术语',mode:'玩法',pvp:'相位对弈',pvp_kit:'对弈卡组',pvp_wheel:'对弈命轮',pvp_posse:'对弈钥令',pvp_state:'对弈词条',enemy:'怪物',posse:'钥令',relic:'造物',covenant:'密契',orison:'刻印',card:'公共卡'};
const realms={'混沌':'chaos','深海':'aequor','血肉':'caro','超维':'ultra'};
const baseRealm=r=>r?.details?.base_realm||r?.realm?.split('·').pop();
function sigil(v){
 if(!realms[v])return icon(v?'wheel':'all',20);
 const local='assets/images/realms/'+realms[v]+'.webp';
 return '<img class="sigil" alt="" src="'+esc(window.artPathFor?.(local)||local)+'">'
}
const titleOf=r=>r?.name_zh||r?.name||r?.name_en||'';
const pveSections=['cards','exalts','derived_cards','derived_effects','talents','enlightens','deepening_skills'];
function skillTerms(q){
 return [q.name_zh,q.name_en,q.game_skill_id,...(q.game_skill_ids||[]),q.game_state_id,...(q.aliases||[]),
  ...(q.card_image_variants||[]).flatMap(v=>[v.name_zh,v.game_skill_id])]
}
function choice(id,label,items,value,extra=''){
 const opts=items.map(i=>Array.isArray(i)?i:[i,i]);
 const name=opts.find(([k])=>String(k)===String(value))?.[1]||label;
 return '<label class="choice '+(value&&value!==items[0]?.[0]?'chosen':'')+'">'+extra+'<span>'+esc(name)+'</span>'+icon('down',14)+'<select id="'+id+'" aria-label="'+esc(label)+'">'+opts.map(([k,t])=>'<option value="'+esc(k)+'" '+(String(value)===String(k)?'selected':'')+'>'+esc(t)+'</option>').join('')+'</select></label>'
}
const prefs={
 read(key,fallback){try{return JSON.parse(localStorage.getItem('morimens.atlas.'+key))??fallback}catch{return fallback}},
 write(key,value){try{localStorage.setItem('morimens.atlas.'+key,JSON.stringify(value));return true}catch{return false}}
};
const favorites=new Set(prefs.read('favorites',[])),compareList=[];
function starBtn(r,full=false){const on=favorites.has(r.id),label=on?'取消收藏':'收藏';return '<button class="star '+(full?'btn':'')+'" data-star="'+r.id+'" aria-pressed="'+on+'" aria-label="'+label+' '+esc(r.name)+'" title="'+label+'">'+icon('star',full?17:18)+(full?(on?'已收藏':'收藏'):'')+'</button>'}
function route(r){return '#'+r.type+'/'+encodeURIComponent(r.id.split(':')[1])}
function lookup(s){return byId.get(s)}
function btn(action,label,glyph,cl='btn'){return '<button class="'+cl+'" data-action="'+action+'" title="'+esc(label)+'">'+(glyph?icon(glyph):'')+esc(label)+'</button>'}
function labelLine(t){return '<div class="eyebrow"><i></i>'+esc(t)+'</div>'}
let noticeTimer;
function toast(t){const e=$('#toast');e.textContent=t;e.classList.add('open');clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>e.classList.remove('open'),2200)}
function popup(title,body,cls=''){
 modal.className=cls;modal.innerHTML='<header><h2>'+esc(title)+'</h2><button data-action="close" aria-label="关闭">'+icon('clear',22)+'</button></header><div class="dialog-body">'+body+'</div>';
 if(!modal.open)modal.showModal();modal.scrollTop=0;
}
function closePopup(){modal.close();modal.replaceChildren()}
modal.addEventListener('click',e=>{if(e.target===modal){const b=modal.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)closePopup()}});
modal.addEventListener('close',()=>{if(!modal.open)modal.replaceChildren()});
async function copyText(t,msg='已复制到剪贴板'){try{await navigator.clipboard.writeText(t);toast(msg)}catch{const el=document.createElement('textarea');el.value=t;(modal.open?modal:document.body).append(el);el.select();const ok=document.execCommand('copy');el.remove();if(ok)toast(msg);else popup('选择并复制','<textarea readonly>'+esc(t)+'</textarea>')}}
function saveJson(name,value){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}));a.download=name+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
function link(href,text){return /^https:\/\//.test(href)?'<a class="ext" target="_blank" rel="noopener noreferrer" href="'+esc(href)+'">'+esc(text)+icon('link',14)+'</a>':''}
function info(){
 popup('图鉴指南',`<div class="reading guide"><h3>查找档案</h3><p>输入名称、拼音、技能或效果，按空格组合多个关键词。点亮星标就能在「我的收藏」中找到这份档案。</p>
 <h3>常用快捷键</h3><div class="key-guide"><kbd>/</kbd><span>搜索当前栏目</span><kbd>Enter</kbd><span>打开首个搜索结果</span><kbd>←　→</kbd><span>切换相邻档案</span><kbd>Esc</kbd><span>关闭弹窗或返回列表</span></div>
 <h3>唤醒体与命轮</h3><p>点开唤醒体图片查看立绘和外观。在卡牌下方切换启灵、超限等效果，点「展开」同时查看各项变化。「档案」可阅读故事，「养成」可计算材料与升级经验。命轮页可对比叠位前后的效果和属性。</p>
 <h3>关卡地图</h3><p>在目录上方切换难度或层数。「关卡详情」可查目标、星级和奖励。点开「共鸣」可沿前置关系查看各级效果。</p>
 <p>点击图例依次定位同类节点，或在「节点一览」搜索敌人、事件或坐标，如 5,7。点击敌人可以查看该场战斗的怪物档案与行动意图。</p>
 <h3>资料库</h3><p>点击「全部资料」浏览七类档案，或直接搜索。进入造物后，同时选「原初」和「主宰」，再选「黄金」，就能看到两类黄金造物。再次点击可取消选择。复制地址栏链接就能分享筛选结果。</p>
 <p>把鼠标移到造物图标上可预览效果。点开造物后，按篇章和品质切换版本，或展开「对照其他版本」比较效果。</p>
 <p>从造物详情可以查找携带它入场的关卡。密契可按部位查看主属性，怪物也能按招式、意图或效果搜索。</p>
 <h3>相位对弈</h3><p>分别浏览唤醒体卡组、命轮、钥令和对弈词条。从词条详情可反查相关卡牌。点开「对弈手册」查看段位、训练阵容和历届赛季。</p>
 <h3>资料来源</h3><div class="credit-links">${link('https://morimens.huijiwiki.com/wiki/官方网站','忘却前夜中文维基')}${link('https://skeydb.com/','SKeyDB · dansa 与贡献者')}${link(db.coverage.localization,'Morimens Localizations')}${link('https://qingdengbuyi.top/morimens-tools.html#zones','青灯不弈')}${link('https://www.kaiden.gg/morimens/traphase/','Kaiden.gg')}</div></div>`)
}

function imageAttrs(path){
 const attr=window.atlasParts?.art_index?.[path]?'data-art':'src';
 return attr+'="'+esc(path)+'"'
}
