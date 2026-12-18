// Trend Hacker — Радар заказов: живые заказы на видео с открытых API.
// Работает внутри TrendHacker.exe (там есть локальный сервер-посредник).
{
const R=document.getElementById('radar');
const $=s=>R.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const PRESETS=["video editing","video editor","reels","youtube video editing","short form video","tiktok video","motion graphics","ai video","podcast editing","after effects","premiere pro","capcut"];
const SUBS=[["HireAnEditor","r/HireAnEditor"],["VideoEditingRequests","r/VideoEditingRequests"],["forhire","r/forhire"]];
const ALIAS={"United States":"United States of America","USA":"United States of America","Czech Republic":"Czechia","Bosnia and Herzegovina":"Bosnia and Herz.","Dominican Republic":"Dominican Rep.","Central African Republic":"Central African Rep.","Congo, The Democratic Republic of the":"Dem. Rep. Congo","Democratic Republic of the Congo":"Dem. Rep. Congo","North Macedonia":"Macedonia","Macedonia, The Former Yugoslav Republic of":"Macedonia","Russian Federation":"Russia","Korea, Republic of":"South Korea","Republic of Korea":"South Korea","Viet Nam":"Vietnam","Iran, Islamic Republic of":"Iran","Syrian Arab Republic":"Syria","Lao People's Democratic Republic":"Laos","Tanzania, United Republic of":"Tanzania","Moldova, Republic of":"Moldova","Ivory Coast":"Côte d'Ivoire","Cote d'Ivoire":"Côte d'Ivoire","Eswatini":"eSwatini","Swaziland":"eSwatini","South Sudan":"S. Sudan","Brunei Darussalam":"Brunei","Palestinian Territory":"Palestine","Hong Kong":"China","Singapore":"Malaysia","Bahrain":"Qatar","Malta":"Italy","Mauritius":"Madagascar","Maldives":"India"};
const RU={"United States of America":"США","United Kingdom":"Великобритания","Germany":"Германия","India":"Индия","Australia":"Австралия","Canada":"Канада","France":"Франция","Netherlands":"Нидерланды","Spain":"Испания","Italy":"Италия","United Arab Emirates":"ОАЭ","Saudi Arabia":"Саудовская Аравия","Pakistan":"Пакистан","Bangladesh":"Бангладеш","Philippines":"Филиппины","Poland":"Польша","Lithuania":"Литва","Russia":"Россия","Kazakhstan":"Казахстан","Brazil":"Бразилия","Mexico":"Мексика","Ireland":"Ирландия","Switzerland":"Швейцария","Sweden":"Швеция","Norway":"Норвегия","Denmark":"Дания","Israel":"Израиль","Turkey":"Турция","Nigeria":"Нигерия","Egypt":"Египет","South Africa":"ЮАР","Indonesia":"Индонезия","Malaysia":"Малайзия","Japan":"Япония","China":"Китай","South Korea":"Южная Корея","New Zealand":"Новая Зеландия","Belgium":"Бельгия","Austria":"Австрия","Portugal":"Португалия","Ukraine":"Украина","Romania":"Румыния","Qatar":"Катар","Kenya":"Кения","Vietnam":"Вьетнам","Thailand":"Таиланд","Sri Lanka":"Шри-Ланка","Nepal":"Непал","Greece":"Греция","Czechia":"Чехия","Hungary":"Венгрия","Argentina":"Аргентина","Colombia":"Колумбия","Chile":"Чили","Peru":"Перу","Morocco":"Марокко","Kuwait":"Кувейт","Oman":"Оман","Jordan":"Иордания","Lebanon":"Ливан","Finland":"Финляндия","Latvia":"Латвия","Estonia":"Эстония","Serbia":"Сербия","Croatia":"Хорватия","Bulgaria":"Болгария","Georgia":"Грузия","Armenia":"Армения","Uzbekistan":"Узбекистан","Belarus":"Беларусь"};
const rn=n=>RU[n]||n;

let S={on:new Set(["video editing","reels","short form video","youtube video editing"]),custom:[],subs:new Set(["HireAnEditor","VideoEditingRequests"]),auto:true,country:null,minUsd:0,sort:"new"};
let seen={};      // id -> запись
let events=[];    // лента изменений статусов
let items=[];     // текущие видимые заказы
let online=null,lastAt=null,timer=null,stTimer=null,busy=false,lastErr="";
try{const o=JSON.parse(localStorage.getItem('th_radar')||'{}');seen=o.seen||{};events=o.events||[];if(o.s){S.on=new Set(o.s.on);S.custom=o.s.custom||[];S.subs=new Set(o.s.subs);S.minUsd=o.s.minUsd||0}}catch(e){}
const save=()=>{try{const ids=Object.keys(seen);if(ids.length>2500){ids.sort((a,b)=>seen[a].first-seen[b].first).slice(0,ids.length-2500).forEach(i=>delete seen[i])}localStorage.setItem('th_radar',JSON.stringify({seen,events:events.slice(0,300),s:{on:[...S.on],custom:S.custom,subs:[...S.subs],minUsd:S.minUsd}}))}catch(e){}};

const now=()=>Date.now()/1000;
const ago=t=>{const s=now()-t;if(s<60)return 'только что';if(s<3600)return Math.floor(s/60)+' мин назад';if(s<86400)return Math.floor(s/3600)+' ч назад';return Math.floor(s/86400)+' дн назад'};
const usd=v=>v==null||isNaN(v)?'—':'$'+Math.round(v).toLocaleString('ru');
const med=a=>{if(!a.length)return null;const b=[...a].sort((x,y)=>x-y),m=b.length>>1;return b.length%2?b[m]:(b[m-1]+b[m])/2};

function stLabel(p){
 const f=(p.frontend_project_status||'').toLowerCase(),s=(p.status||'').toLowerCase();
 if(f=='work_in_progress'||f=='complete'||p.awarded)return['hired','Исполнитель выбран'];
 if(s=='closed'||s=='frozen'||f=='closed')return['closed','Закрыт без найма'];
 if(s=='active'||f=='open')return['open','Открыт'];
 return['other',s||f||'—'];
}

async function j(u){const r=await fetch(u,{cache:'no-store'});const t=await r.json().catch(()=>({}));if(!r.ok)throw new Error((t&&t.error)||('HTTP '+r.status));return t}

async function ping(){try{const r=await j('/api/ping');online=!!r.ok}catch(e){online=false}}

function fromFL(res){
 const out=[],P=(res&&res.result&&res.result.projects)||[],U=(res&&res.result&&res.result.users)||{};
 P.forEach(p=>{
  const cur=p.currency||{},rate=+cur.exchange_rate||1,b=p.budget||{},bs=p.bid_stats||{};
  const u=U[p.owner_id]||U[String(p.owner_id)]||{};
  const cn=(u.location&&u.location.country&&u.location.country.name)||(p.location&&p.location.country&&p.location.country.name)||'';
  const lo=b.minimum!=null?b.minimum*rate:null,hi=b.maximum!=null?b.maximum*rate:lo;
  out.push({id:'fl'+p.id,raw:p.id,src:'Freelancer',title:p.title||'',url:'https://www.freelancer.com/projects/'+(p.seo_url||p.id),type:p.type=='hourly'?'почасово':'фикс',lo,hi,mid:lo!=null&&hi!=null?(lo+hi)/2:lo,cur:(cur.sign||'')+(b.minimum??'')+(b.maximum?'–'+b.maximum:'')+' '+(cur.code||''),bids:bs.bid_count??null,avg:bs.bid_avg!=null?bs.bid_avg*rate:null,country:ALIAS[cn]||cn,t:p.time_submitted||p.submitdate||now(),st:stLabel(p),skills:(p.jobs||[]).map(x=>x.name).slice(0,4)});
 });
 return out;
}
function fromRD(res,sub){
 return ((res&&res.data&&res.data.children)||[]).map(c=>c.data).filter(d=>d&&!d.stickied&&(sub!='forhire'||/hiring/i.test(d.title+' '+(d.link_flair_text||''))&&/video|edit|reel|youtube|tiktok|motion|short/i.test(d.title+' '+(d.selftext||'').slice(0,400)))).map(d=>{
  const m=(d.title+' '+(d.selftext||'').slice(0,600)).match(/\$\s?(\d{1,5}(?:[.,]\d+)?)(?:\s?(?:-|–|to)\s?\$?\s?(\d{1,5}))?/);
  const lo=m?parseFloat(m[1].replace(',','.')):null,hi=m&&m[2]?parseFloat(m[2]):lo;
  return{id:'rd'+d.id,src:'Reddit · r/'+sub,title:d.title,url:'https://www.reddit.com'+d.permalink,type:d.link_flair_text||'пост',lo,hi,mid:lo!=null?(lo+(hi||lo))/2:null,cur:m?m[0]:'бюджет в тексте',bids:d.num_comments??null,avg:null,country:'',t:d.created_utc,st:['open','Открыт'],skills:[]};
 });
}

async function refresh(){
 if(busy)return;busy=true;lastErr='';$('#rstat').textContent='Обновляю…';
 await ping();
 if(!online){busy=false;render();return}
 const qs=[...S.on,...S.custom];
 const got=new Map();
 const jobs=[...qs.map(q=>j('/api/fl/active?q='+encodeURIComponent(q)).then(r=>fromFL(r)).catch(e=>{lastErr='Freelancer: '+e.message;return[]})),...[...S.subs].map(s=>j('/api/reddit?sub='+s).then(r=>fromRD(r,s)).catch(e=>{lastErr='Reddit: '+e.message;return[]}))];
 for(const arr of await Promise.all(jobs))arr.forEach(x=>got.set(x.id,x));
 const fresh=[],hadAny=Object.keys(seen).length>0;
 got.forEach(x=>{const o=seen[x.id];if(!o){fresh.push(x.id);seen[x.id]={first:now(),title:x.title,mid:x.mid,country:x.country,src:x.src,raw:x.raw,st:x.st[0],t:x.t,url:x.url,check:now()}}else{o.mid=x.mid;o.t=x.t}x.isNew=!o&&hadAny});
 items=[...got.values()];
 lastAt=new Date();busy=false;save();render(fresh);
}

// Проверка статусов: что из виденного уже нашло исполнителя или закрылось.
async function checkStatus(){
 if(!online)return;
 const ids=Object.entries(seen).filter(([k,v])=>k.startsWith('fl')&&v.st=='open'&&now()-v.first<14*86400).sort((a,b)=>a[1].check-b[1].check).slice(0,80);
 if(!ids.length)return;
 try{
  const r=await j('/api/fl/projects?ids='+ids.map(([k,v])=>v.raw).join(','));
  const P=(r.result&&r.result.projects)||{};
  const list=Array.isArray(P)?P:Object.values(P);
  list.forEach(p=>{const k='fl'+p.id,o=seen[k];if(!o)return;o.check=now();const s=stLabel(p);if(s[0]!=o.st&&s[0]!='other'){events.unshift({t:now(),k,title:o.title,from:o.st,to:s[0],mid:o.mid,country:o.country,url:o.url,life:now()-o.first});o.st=s[0]}});
  ids.forEach(([k])=>{if(seen[k])seen[k].check=now()});
  save();render();
 }catch(e){lastErr='Статусы: '+e.message}
}

// ---------- Отрисовка ----------
let proj,pathG,feats=[];
function initMap(){
 if(!window.topojson||!window.d3||!window.WORLD)return;
 feats=topojson.feature(WORLD,WORLD.objects.countries).features.filter(f=>f.properties.name!='Antarctica');
}
function drawMap(by){
 const svg=$('#rmap');if(!svg||!feats.length)return;
 const W=svg.clientWidth||800,H=Math.round(W*0.48);
 proj=d3.geoNaturalEarth1().fitSize([W,H],{type:'FeatureCollection',features:feats});
 pathG=d3.geoPath(proj);
 const mx=Math.max(1,...Object.values(by).map(v=>v.n));
 let g=feats.map(f=>{const v=by[f.properties.name];const a=v?0.18+0.82*Math.sqrt(v.n/mx):0;return `<path d="${pathG(f)}" fill="${v?`rgba(255,74,61,${a.toFixed(2)})`:'#141418'}" stroke="#2a2a30" stroke-width=".5" data-c="${esc(f.properties.name)}"><title>${esc(rn(f.properties.name))}${v?`: ${v.n} заказов, медиана ${usd(med(v.b))}`:''}</title></path>`}).join('');
 feats.forEach(f=>{const v=by[f.properties.name];if(!v)return;const c=pathG.centroid(f);if(isNaN(c[0]))return;g+=`<circle cx="${c[0]}" cy="${c[1]}" r="${(3+9*Math.sqrt(v.n/mx)).toFixed(1)}" fill="none" stroke="#fff" stroke-opacity=".7" pointer-events="none"/>`});
 svg.setAttribute('viewBox',`0 0 ${W} ${H}`);svg.style.height=H+'px';svg.innerHTML=g;
}
function hist(vals){
 const B=[[0,50],[50,100],[100,250],[250,500],[500,1000],[1000,2500],[2500,1e9]],L=['<$50','$50–100','$100–250','$250–500','$500–1k','$1–2.5k','>$2.5k'];
 const c=B.map(([a,b])=>vals.filter(v=>v>=a&&v<b).length),m=Math.max(1,...c);
 return c.map((n,i)=>`<div class="hb"><span>${L[i]}</span><div><i style="width:${n/m*100}%"></i></div><b>${n}</b></div>`).join('');
}
function hours(arr){
 const n=now(),c=Array(24).fill(0);arr.forEach(x=>{const h=Math.floor((n-x.t)/3600);if(h>=0&&h<24)c[23-h]++});const m=Math.max(1,...c);
 return `<div class="hrs">${c.map((v,i)=>`<i title="${23-i} ч назад: ${v}" style="height:${Math.max(2,v/m*100)}%"></i>`).join('')}</div><div class="lg"><span>24 ч назад</span><span>сейчас</span></div>`;
}
function render(fresh=[]){
 const st=$('#rstat');
 if(online===false){
  st.innerHTML='<b class="dn">Нет связи с сервером.</b> Радар работает только в приложении <b>TrendHacker.exe</b>: оно забирает заказы с Freelancer.com и Reddit напрямую с твоего компьютера.';
  $('#rbody').hidden=true;return;
 }
 $('#rbody').hidden=false;
 st.innerHTML=`<i class="live"></i> Живые данные · обновлено ${lastAt?lastAt.toLocaleTimeString('ru'):'—'} · ${S.auto?'автообновление раз в минуту':'автообновление выключено'}${lastErr?` · <span class="dn">${esc(lastErr)}</span>`:''}`;
 let L=items.filter(x=>(!S.country||x.country==S.country)&&(!S.minUsd||(x.hi??0)>=S.minUsd));
 L.sort(S.sort=='new'?(a,b)=>b.t-a.t:S.sort=='usd'?(a,b)=>(b.mid??-1)-(a.mid??-1):(a,b)=>(a.bids??1e9)-(b.bids??1e9));
 const fl=items.filter(x=>x.src=='Freelancer');
 const by={};fl.forEach(x=>{if(!x.country)return;(by[x.country]=by[x.country]||{n:0,b:[]}).n++;if(x.mid!=null)by[x.country].b.push(x.mid)});
 const mids=L.map(x=>x.mid).filter(v=>v!=null),avgs=L.map(x=>x.avg).filter(v=>v!=null),bids=L.map(x=>x.bids).filter(v=>v!=null);
 const hr=L.filter(x=>now()-x.t<3600).length;
 const ev7=events.filter(e=>now()-e.t<7*86400),hired=ev7.filter(e=>e.to=='hired'),closed=ev7.filter(e=>e.to=='closed');
 $('#rkpi').innerHTML=[[L.length,'открытых заказов сейчас'],[hr,'новых за последний час'],[usd(med(mids)),'медианный бюджет'],[usd(med(avgs)),'средняя ставка исполнителей (медиана)'],[bids.length?Math.round(med(bids)):'—','откликов на заказ (конкуренция)'],[`${hired.length} / ${closed.length}`,'нанято / закрыто без найма за 7 дней']].map(k=>`<div><b>${k[0]}</b><span>${k[1]}</span></div>`).join('');
 drawMap(by);
 const top=Object.entries(by).sort((a,b)=>b[1].n-a[1].n).slice(0,10);
 $('#rcty').innerHTML=(S.country?`<button class="tb" data-cty="">× Все страны</button>`:'')+top.map(([c,v])=>`<button class="cty${S.country==c?' on':''}" data-cty="${esc(c)}"><span>${esc(rn(c))}</span><b>${v.n}</b><em>${usd(med(v.b))}</em></button>`).join('')||'<p class="m">Страны заказчиков появятся после первой загрузки.</p>';
 $('#rhist').innerHTML=hist(mids);
 $('#rhrs').innerHTML=hours(L);
 $('#rlist').innerHTML=L.slice(0,150).map(x=>`<a class="job${fresh.includes(x.id)&&x.isNew?' new':''}" href="${esc(x.url)}" target="_blank" rel="noopener"><div class="jt"><b>${esc(x.title)}</b><span class="st ${x.st[0]}">${esc(x.st[1])}</span></div><div class="jm"><span class="bud">${x.mid!=null?usd(x.lo)+(x.hi&&x.hi!=x.lo?'–'+usd(x.hi).slice(1):''):'—'}</span><span>${esc(x.type)}</span>${x.bids!=null?`<span>${x.src=='Freelancer'?'откликов':'комментариев'}: ${x.bids}</span>`:''}${x.avg!=null?`<span>средняя ставка ${usd(x.avg)}</span>`:''}${x.country?`<span>${esc(rn(x.country))}</span>`:''}<span>${esc(x.src)}</span><span>${ago(x.t)}</span></div>${x.skills.length?`<div class="sk">${x.skills.map(s=>`<i>${esc(s)}</i>`).join('')}</div>`:''}</a>`).join('')||'<p class="m">Пока пусто. Добавь ключевые слова или подожди обновления.</p>';
 $('#rev').innerHTML=events.slice(0,60).map(e=>`<a class="ev" href="${esc(e.url)}" target="_blank" rel="noopener"><span class="st ${e.to}">${e.to=='hired'?'Нанят':'Закрыт'}</span><b>${esc(e.title)}</b><em>${usd(e.mid)} · ${esc(rn(e.country)||'—')} · через ${Math.max(1,Math.round(e.life/3600))} ч · ${ago(e.t)}</em></a>`).join('')||'<p class="m">Радар запоминает каждый заказ и раз в 3 минуты проверяет, нашёл ли заказчик исполнителя или закрыл заказ. События появятся здесь.</p>';
 const tags=[...PRESETS,...S.custom.filter(c=>!PRESETS.includes(c))];
 $('#rq').innerHTML=tags.map(q=>`<button class="chip${S.on.has(q)||S.custom.includes(q)?' on':''}" data-q="${esc(q)}">${esc(q)}</button>`).join('')+SUBS.map(([k,l])=>`<button class="chip rd${S.subs.has(k)?' on':''}" data-sub="${k}">${l}</button>`).join('');
}

R.innerHTML=`<div class="rw">
<div class="ttop"><button class="tb" data-ract="close">← К карте</button><b class="rtitle">Радар заказов на видео</b><span><button class="tb" data-ract="now">Обновить</button> <button class="tb" data-ract="auto">Авто: вкл</button></span></div>
<p id="rstat" class="m"></p>
<div class="rctl"><div id="rq" class="chips2"></div>
<form id="rform"><input id="rin" placeholder="Своё ключевое слово, напр. wedding video" aria-label="Своё ключевое слово"><button class="tb">Добавить</button></form>
<label class="m">Бюджет от <select id="rmin"><option value="0">любой</option><option value="50">$50</option><option value="100">$100</option><option value="250">$250</option><option value="500">$500</option><option value="1000">$1000</option></select></label>
<label class="m">Сортировка <select id="rsort"><option value="new">сначала новые</option><option value="usd">дороже</option><option value="comp">меньше конкурентов</option></select></label></div>
<div id="rbody">
<div id="rkpi" class="rkpi"></div>
<div class="rgrid">
<section class="pan"><h2>Откуда заказчики</h2><p class="m">Цвет — сколько открытых заказов из страны. Нажми страну в списке, чтобы отфильтровать.</p><svg id="rmap" role="img" aria-label="Карта заказчиков"></svg><div id="rcty" class="rcty"></div></section>
<section class="pan"><h2>Сколько платят</h2><p class="m">Бюджеты открытых заказов в долларах.</p><div id="rhist"></div><h2 style="margin-top:16px">Когда публикуют</h2><p class="m">Новые заказы по часам за последние сутки.</p><div id="rhrs"></div></section>
</div>
<div class="rgrid">
<section class="pan"><h2>Заказы прямо сейчас</h2><div id="rlist" class="rlist"></div></section>
<section class="pan"><h2>Кого наняли, что закрыли</h2><p class="m">Из заказов, которые радар видел.</p><div id="rev" class="rlist"></div></section>
</div>
<section class="pan" style="margin-top:14px"><h2>Тренды платформ</h2><p class="m">Внутренние алгоритмы Instagram никто снаружи не видит — ни одна платформа не отдаёт их наружу. Ближе всего к «потокам» — эти открытые источники:</p>
<ul class="lk"><li><a href="https://ads.tiktok.com/business/creativecenter/inspiration/popular/hashtag/pc/en" target="_blank" rel="noopener">TikTok Creative Center</a> — растущие хэштеги, песни, авторы и ролики по странам, с графиками за 7–120 дней. Тренды TikTok обычно через 1–3 недели приходят в Reels.</li><li><a href="https://trends.google.com/trends/explore?gprop=youtube" target="_blank" rel="noopener">Google Trends → поиск YouTube</a> — что люди ищут на YouTube, по странам и темам.</li><li>Instagram: при создании Reels в библиотеке аудио трек со стрелкой ↗ — растущий. В профессиональной панели — статистика охвата неподписчиков: это и есть показатель того, что алгоритм тебя «двигает».</li></ul></section>
<p class="m" style="margin-top:12px">Источники: открытый API Freelancer.com и Reddit. Upwork закрыл свои RSS-ленты в августе 2024 года, поэтому его заказов здесь нет. Суммы, которые заказчики реально заплатили исполнителям, не публикует ни одна площадка — радар показывает бюджеты, ставки откликов и факт найма.</p>
</div></div>`;
initMap();
function open(){R.hidden=false;document.body.style.overflow='hidden';render();refresh();clearInterval(timer);clearInterval(stTimer);timer=setInterval(()=>{if(S.auto&&!R.hidden)refresh()},60000);stTimer=setInterval(()=>{if(!R.hidden)checkStatus()},180000);setTimeout(checkStatus,8000)}
function close(){R.hidden=true;document.body.style.overflow=''}
R.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.ract=='close')close();
 else if(b.dataset.ract=='now')refresh();
 else if(b.dataset.ract=='auto'){S.auto=!S.auto;b.textContent='Авто: '+(S.auto?'вкл':'выкл');render()}
 else if(b.dataset.q!=null){const q=b.dataset.q;if(S.custom.includes(q)){S.custom=S.custom.filter(x=>x!=q)}else if(S.on.has(q))S.on.delete(q);else S.on.add(q);save();render();refresh()}
 else if(b.dataset.sub){const s=b.dataset.sub;S.subs.has(s)?S.subs.delete(s):S.subs.add(s);save();render();refresh()}
 else if(b.dataset.cty!=null){S.country=b.dataset.cty||null;render()}
});
$('#rform').addEventListener('submit',e=>{e.preventDefault();const v=$('#rin').value.trim().slice(0,60);if(v&&!S.custom.includes(v)){S.custom.push(v);$('#rin').value='';save();render();refresh()}});
$('#rmin').value=S.minUsd;$('#rmin').addEventListener('change',()=>{S.minUsd=+$('#rmin').value;save();render()});
$('#rsort').addEventListener('change',()=>{S.sort=$('#rsort').value;render()});
addEventListener('keydown',e=>{if(!R.hidden&&e.code=='Escape')close()});
const ro=new ResizeObserver(()=>{if(!R.hidden)render()});ro.observe(R);
document.querySelectorAll('[data-radar]').forEach(b=>b.addEventListener('click',open));
}
