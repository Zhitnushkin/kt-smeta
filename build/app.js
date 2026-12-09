{
const LS='kt.v1', LS_CHG='kt.chg', LS_BK='kt.bk', LS_TYPE='kt.type';
const $app=document.getElementById('app');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad2=n=>String(n).padStart(2,'0');
const today=()=>{const d=new Date();return d.getFullYear()+'-'+pad2(d.getMonth()+1)+'-'+pad2(d.getDate())};
const shift=(iso,k)=>{const [y,m,d]=iso.split('-').map(Number);const t=new Date(y,m-1,d+k);return t.getFullYear()+'-'+pad2(t.getMonth()+1)+'-'+pad2(t.getDate())};
const ru=iso=>{if(!iso)return'';const [y,m,d]=iso.split('-');return d+'.'+m+'.'+y};
const dayName=iso=>iso===today()?'Сегодня':iso===shift(today(),-1)?'Вчера':ru(iso);
const money=n=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2}).format(Math.round((+n||0)*100)/100)+' ₽';
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const num=v=>(v===''||v==null||isNaN(+v))?null:+v;
const TYPES={cash:'Выдано',bank:'Перечислено без НДС'};
const HEAD=[['client','Client','Клиент'],['agency','Agency','Агентство'],['product','Product','Продукт'],['agencyProducer','Agency Producer','Продюсер агентства'],['title','Title','Название ролика'],['producer','Producer','Продюсер'],['date','Date','Даты съёмки'],['director','Director','Режиссёр']];

let TPL=null, POS={}, SECS=[];
let P={}; try{P=JSON.parse(localStorage.getItem(LS)||'{}')}catch(e){}
const view={name:'home',pid:null,draft:null,sheet:null,showPad:true,arch:false,tab:'log'};

/* ---------- хранение (только на устройстве) ---------- */
function persistLocal(){try{localStorage.setItem(LS,JSON.stringify(P));localStorage.setItem(LS_CHG,Date.now())}catch(e){toast('Не удалось сохранить: память браузера заполнена')}}
function save(id){P[id].upd=Date.now();persistLocal()}
try{navigator.storage&&navigator.storage.persist&&navigator.storage.persist()}catch(e){}
const isDesktop=()=>matchMedia('(pointer:fine)').matches&&!/iPhone|iPad|Android/i.test(navigator.userAgent);
async function shareFile(name,blob,type,mode){
  const file=new File([blob],name,{type});
  if(mode!=='download'&&navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file],title:name})}catch(e){if(e.name!=='AbortError')throw e;return false}return true}
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},4000);return true;
}
/* ---------- резервная копия ---------- */
const BK_EVERY=3*3600e3;
let BK={};try{BK=JSON.parse(localStorage.getItem(LS_BK)||'{}')}catch(e){}
const bkSave=()=>{try{localStorage.setItem(LS_BK,JSON.stringify(BK))}catch(e){}};
const lastChange=()=>+(localStorage.getItem(LS_CHG)||0);
const needBackup=()=>Object.keys(P).length>0&&lastChange()>(BK.at||0)&&Date.now()-(BK.at||0)>BK_EVERY;
async function doBackup(){
  try{const ok=await shareFile('Коровин и Тихомиров — резервная копия.json',new Blob([JSON.stringify({app:'kt',v:1,at:Date.now(),projects:P})]),'application/json');
    if(ok){BK.at=Date.now();bkSave();toast('Резервная копия сохранена');render()}}
  catch(e){toast('Не удалось сохранить копию')}
}
const agoText=t=>{if(!t)return'ещё не сохранялась';const m=Math.round((Date.now()-t)/60000);if(m<1)return'только что';if(m<60)return m+' мин назад';if(m<1440)return Math.round(m/60)+' ч назад';const d=new Date(t);return pad2(d.getDate())+'.'+pad2(d.getMonth()+1)+'.'+d.getFullYear()};

/* ---------- helpers ---------- */
function toast(t){const e=document.createElement('div');e.className='toast';e.textContent=t;document.body.appendChild(e);setTimeout(()=>e.remove(),2600)}
const gross=(net,rate,vat)=>(+net||0)/(1-(+rate||0)/100)*(vat?1.05:1);
const expTotal=x=>gross(x.amount,x.rate,x.vat);
const taxText=(rate,vat)=>[(+rate?'налог '+(+rate)+'%':''),vat?'НДС 5%':''].filter(Boolean).join(' + ');
function stats(p){let cash=0,bank=0;(p.expenses||[]).forEach(x=>{if(x.type==='bank')bank+=expTotal(x);else cash+=expTotal(x)});return{cash,bank,all:cash+bank}}
function taxRows(d,row){const rate=num(String(d.rate??'').replace(',','.'))||0;
  const rates=[...new Set([0,6,10,12,15,...Object.values(P).flatMap(q=>[...(q.incomes||[]),...(q.expenses||[])]).map(x=>+x.rate||0)])].sort((a,b)=>a-b);
  return row('Налог, %',`<input data-f="rate" inputmode="decimal" value="${esc(d.rate)}" placeholder="0">`)+
   `<div class="chips wrap">${rates.map(r=>`<button class="chip ${rate===r&&String(d.rate??'')!==''?'on':''}" data-pick="rate" data-v="${r}">${r}%</button>`).join('')}<button class="chip ${d.vat?'on':''}" data-act="vat">${d.vat?'✓ ':''}+ НДС 5%</button></div>`}
function evalExpr(s){ if(!s)return 0; const t=s.replace(/,/g,'.').match(/(\d*\.?\d+|\d+\.|[+\-×÷])/g)||[];
  const nums=[],ops=[];
  for(const tok of t){ if(/[+\-×÷]/.test(tok)){ops.push(tok)} else nums.push(parseFloat(tok)) }
  if(nums.length===0)return 0; while(ops.length>=nums.length)ops.pop();
  const a=[nums[0]],o=[];for(let i=0;i<ops.length;i++){const op=ops[i],n=nums[i+1];
    if(op==='×')a[a.length-1]*=n;else if(op==='÷')a[a.length-1]=n?a[a.length-1]/n:0;else{o.push(op);a.push(n)}}
  return Math.round(a.reduce((s,v,i)=>i?(o[i-1]==='+'?s+v:s-v):v,0)*100)/100 }
const posName=(p,r)=>{const x=POS[r];if(!x)return'Позиция не найдена';return (p&&p.rowNames&&p.rowNames[r])||x.n||'Свободная строка'};
const renamed=(p,r)=>!!(p&&p.rowNames&&p.rowNames[r]&&POS[r]&&POS[r].n&&p.rowNames[r]!==POS[r].n);
const incGross=x=>gross(x.net,x.rate,x.vat);
function incStats(p){let net=0,gr=0;(p.incomes||[]).forEach(x=>{net+=+x.net||0;gr+=incGross(x)});return{net,gr}}
const posSec=r=>POS[r]?SECS[POS[r].s]:'';
const isFree=r=>POS[r]&&!POS[r].n;
function recentRows(p){const seen=new Set(),out=[];
  const mine=[...(p.expenses||[])].sort((a,b)=>(b.t||0)-(a.t||0)),other=Object.values(P).filter(q=>q!==p).flatMap(q=>q.expenses||[]).sort((a,b)=>(b.t||0)-(a.t||0));
  [...mine,...other].forEach(x=>{if(POS[x.row]&&!seen.has(x.row)&&(!isFree(x.row)||p.rowNames?.[x.row])){seen.add(x.row);out.push(x.row)}});return out}
function rowSums(p){const m={};(p.expenses||[]).forEach(x=>{const g=m[x.row]=m[x.row]||{cash:0,bank:0,n:0,com:0};g[x.type==='bank'?'bank':'cash']+=expTotal(x);g.n++;if(x.comment)g.com++});return m}

/* ---------- экраны ---------- */
function render(){
  if(!TPL){$app.innerHTML='<header><h1>Коровин и Тихомиров</h1></header><main><div class="empty">Загрузка шаблона…</div></main>';return}
  const v=view, p=P[v.pid];
  if(v.draft) return renderEntry(p);
  if(v.name==='project'&&p) return renderProject(p);
  if(v.name==='edit') return renderEditProject(p);
  renderHome();
}
function shell(title,left,right,body,bar=''){
  $app.innerHTML=`<header>${left||'<span class="ib ghost"></span>'}<h1>${esc(title)}</h1>${right||'<span class="ib ghost"></span>'}</header><main>${!view.draft&&needBackup()?`<div class="bk"><div>Резервная копия: ${agoText(BK.at)}. Есть новые записи.</div><button class="btn inc" data-act="backup">Обновить копию</button></div>`:''}${body}</main>${bar}`+(view.sheet?sheetHtml():'');
}
function renderHome(){
  const list=Object.values(P).sort((a,b)=>(b.upd||0)-(a.upd||0));
  const act=list.filter(p=>!p.archived),arch=list.filter(p=>p.archived);
  // остаток наличных, как в смете: получено (без налога) − выдано наличными; безнал не учитывается
  const card=p=>{const s=stats(p),rest=incStats(p).net-s.cash;return `<button class="item" data-open="${esc(p.id)}"><div class="t"><div>${esc(p.name)}</div><div class="small muted">Выдано ${money(s.cash)} · Перечислено ${money(s.bank)}${(p.incomes||[]).length?' · Приход '+money(incStats(p).net):''}</div><div class="small" style="color:${rest<0?'var(--bad)':'var(--ok)'};font-weight:600">Остаток ${money(rest)}</div></div><div class="a">${money(s.all)}</div></button>`};
  shell('Проекты','',`<button class="ib" data-act="newp" aria-label="Новый проект">＋</button>`,
   `<p class="hint" style="text-align:center">Расходы директора → смета «Коровин и Тихомиров»</p>`+
   (act.length?`<div class="list">${act.map(card).join('')}</div>`:`<div class="empty">Проектов пока нет.<br>Создайте первый — например, по названию ролика.</div>`)+
   `<div class="btns"><button class="btn main wide" data-act="newp">Новый проект</button></div>`+
   (arch.length?`<h2><button class="chip" data-act="arch">${view.arch?'Скрыть':'Показать'} архив (${arch.length})</button></h2>${view.arch?`<div class="list">${arch.map(card).join('')}</div>`:''}`:'')+
   `<div class="btns"><button class="btn" data-act="backup">Резервная копия</button><button class="btn" data-act="restore">Восстановить</button></div><input type="file" id="restore" accept=".json,application/json" hidden><p class="note">Работает без интернета. Данные хранятся на этом телефоне. Резервная копия: ${agoText(BK.at)}.</p>`);
}
function renderProject(p){
  const s=stats(p),rest=incStats(p).net-s.cash;
  const kpis=`<div class="kpis"><div class="kpi"><span>Выдано</span><b style="color:var(--acc)">${money(s.cash)}</b></div><div class="kpi"><span>Перечислено без НДС</span><b class="a bank">${money(s.bank)}</b></div><div class="kpi"><span>Всего</span><b>${money(s.all)}</b></div><div class="kpi"><span>Остаток</span><b style="color:${rest<0?'var(--bad)':'var(--ok)'}">${money(rest)}</b></div></div>`;
  const seg=`<div class="seg" role="tablist"><button class="${view.tab!=='pos'&&view.tab!=='inc'?'on':''}" data-act="tablog" role="tab">По дням</button><button class="${view.tab==='pos'?'on':''}" data-act="tabpos" role="tab">По статьям</button><button class="${view.tab==='inc'?'on':''}" data-act="tabinc" role="tab">Приход</button></div>`;
  let list='';
  if(view.tab==='inc') return renderInc(p,seg);
  if(view.tab==='pos'){
    const m=rowSums(p),rows=Object.keys(m).map(Number).filter(r=>POS[r]).sort((a,b)=>a-b);
    const bySec={};rows.forEach(r=>(bySec[POS[r].s]=bySec[POS[r].s]||[]).push(r));
    list=rows.length?`<p class="hint">Так позиции лягут в смету: «Выдано» → столбец E, «Перечислено без НДС» → F. Нажмите позицию, чтобы добавить по ней расход.</p>`+Object.keys(bySec).map(si=>`<h2>${esc(SECS[si])}</h2><div class="list">${bySec[si].map(r=>{const g=m[r];
      return `<button class="item" data-addpos="${r}"><div class="t"><div class="wrap">${esc(posName(p,r))}</div><div class="small muted">стр. ${r} · ${g.n} ${g.n===1?'запись':g.n<5?'записи':'записей'}${g.com?' · комментарии → K':''}</div></div><div class="sums">${g.cash?`<div class="a cash">${money(g.cash)}</div>`:''}${g.bank?`<div class="a bank">${money(g.bank)}</div>`:''}</div></button>`}).join('')}</div>`).join(''):`<div class="empty">Записей пока нет. Нажмите «Добавить расход».</div>`;
  }else{
    const items=[...(p.expenses||[])].sort((a,b)=>(b.date||'').localeCompare(a.date||'')||(b.t||0)-(a.t||0));
    const groups={};items.forEach(x=>(groups[x.date]=groups[x.date]||[]).push(x));
    list=items.length?Object.keys(groups).map(d=>`<h2>${esc(dayName(d))}</h2><div class="list">${groups[d].map(x=>{const tp=x.type==='bank'?'bank':'cash';
      return `<button class="item" data-edit="${esc(x.id)}"><div class="t"><div>${esc(posName(p,x.row))}</div><div class="small muted"><span class="tag ${tp}">${tp==='bank'?'Перечислено':'Выдано'}</span>${esc([taxText(x.rate,x.vat)?money(x.amount)+' + '+taxText(x.rate,x.vat):'',x.comment,posSec(x.row)].filter(Boolean).join(' · '))}</div></div><div class="a ${tp}">${money(expTotal(x))}</div></button>`}).join('')}</div>`).join('')
      :`<div class="empty">Записей пока нет. Нажмите «Добавить расход».</div>`;
  }
  shell(p.name,`<button class="ib" data-act="home" aria-label="Назад">‹</button>`,`<button class="ib" data-act="editp" aria-label="Настройки проекта">⋯</button>`,seg+kpis+list,
   `<div class="bar"><div class="in"><button class="save" data-act="newexp">Добавить расход</button></div></div>`);
}
function renderInc(p,seg){
  const st=incStats(p),L=[...(p.incomes||[])].sort((a,b)=>(b.date||'').localeCompare(a.date||'')||(b.t||0)-(a.t||0)),groups=incomeGroups(p),over=groups.length>INC_SLOTS;
  const body=seg+`<div class="kpis"><div class="kpi"><span>Без налога</span><b style="color:var(--ok)">${money(st.net)}</b></div><div class="kpi"><span>С налогом</span><b>${money(st.gr)}</b></div><div class="kpi"><span>Мест в смете</span><b style="color:${over?'var(--bad)':'inherit'}">${groups.length} из ${INC_SLOTS}</b></div></div>
   <p class="hint">В смете блок «Получено»: источник → B, сумма без налога → C, налог → D («с налогом 10%»), сумма с налогом считается формулой в E (с НДС 5% — ещё ×1,05). Приходы с одинаковым источником и налогом складываются.</p>
   ${over?`<p class="hint" style="color:var(--bad)">В шаблоне только ${INC_SLOTS} мест для прихода. Сейчас источников ${groups.length}, лишние не попадут в выгрузку — объедините их.</p>`:''}
   ${L.length?`<div class="list">${L.map(x=>`<button class="item" data-edit="${esc(x.id)}"><div class="t"><div>${esc(x.source||'Без источника')}</div><div class="small muted">${esc([dayName(x.date),taxText(x.rate,x.vat)||'без налога','с налогом '+money(incGross(x))].join(' · '))}</div></div><div class="a" style="color:var(--ok)">+${money(x.net)}</div></button>`).join('')}</div>`:`<div class="empty">Приходов пока нет.</div>`}`;
  shell(p.name,`<button class="ib" data-act="home" aria-label="Назад">‹</button>`,`<button class="ib" data-act="editp" aria-label="Настройки проекта">⋯</button>`,body,
   `<div class="bar"><div class="in"><button class="save inc" data-act="newinc">Добавить приход</button></div></div>`);
}
function renderIncEntry(p){
  const d=view.draft, amt=evalExpr(d.expr), hasOp=/[+\-×÷]/.test(d.expr), rate=num(String(d.rate).replace(',','.'))||0, g=gross(amt,rate,d.vat);
  const row=(lab,inner)=>`<div class="row"><label>${lab}</label>${inner}</div>`;
  const srcs=[...new Set(Object.values(P).flatMap(q=>q.incomes||[]).sort((a,b)=>(b.t||0)-(a.t||0)).map(x=>(x.source||'').trim()).filter(Boolean))].filter(t=>!d.source||t.toLowerCase().includes(d.source.toLowerCase())&&t!==d.source).slice(0,10);
  const body=`<div class="big inc" data-act="pad">+${money(amt).replace(' ₽','')} ₽</div>
   <div class="expr">${hasOp?esc(d.expr):(amt?'без налога · с налогом '+money(g):'сумма без налога')}</div>
   <div class="rows">
   ${row('Источник',`<input data-f="source" value="${esc(d.source)}" placeholder="Откуда пришли деньги" autocomplete="off">`)}${view.focus==='source'&&srcs.length?`<div class="chips">${srcs.map(t=>`<button class="chip" data-pick="source" data-v="${esc(t)}">${esc(t)}</button>`).join('')}</div>`:''}
   ${taxRows(d,row)}
   ${row('Дата',`<span class="val set">${esc(dayName(d.date))}</span><span class="chev">›</span><input type="date" data-f="date" value="${esc(d.date)}">`)}
   </div>
   ${amt?`<p class="small muted" style="margin:8px 4px">С налогом: ${money(amt)} / (1 − ${rate}%)${d.vat?' × 1,05':''} = <b style="color:var(--ink)">${money(g)}</b></p>`:''}
   ${d.id?`<div class="btns" style="margin-top:16px"><button class="btn danger wide" data-act="delentry">Удалить запись</button></div>`:''}
   ${view.showPad?`<div style="height:300px"></div>`:''}`;
  const padHtml=view.showPad?`<div class="pad">${['7','8','9','÷','4','5','6','×','1','2','3','−',',','0','⌫','+'].map(k=>`<button data-k="${k}" class="${'÷×−+'.includes(k)?'op':''}" aria-label="${k==='⌫'?'Стереть':k}">${k}</button>`).join('')}</div>`:'';
  shell(d.id?'Приход':'Новый приход',`<button class="ib" data-act="cancel" aria-label="Закрыть">✕</button>`,'',body,
   `<div class="bar"><div class="in" style="flex-direction:column;gap:0;align-items:stretch">${padHtml}<div style="display:flex;gap:12px;align-items:center;padding-top:10px">
   <button class="save inc" data-act="saveentry" ${amt>0?'':'disabled'}>Сохранить</button></div></div></div>`);
  if(view.focus){const el=$app.querySelector(`[data-f="${view.focus}"]`);if(el){el.focus();const l=el.value.length;try{el.setSelectionRange(l,l)}catch(e){}}}
}
function renderEditProject(p){
  const isNew=!p; const d=p||{name:'',head:{}};const h=d.head||{};
  shell(isNew?'Новый проект':'Настройки проекта',`<button class="ib" data-act="${isNew?'home':'back'}" aria-label="Назад">‹</button>`,'',
   `<label class="field"><span>Название проекта</span><input id="f-name" value="${esc(d.name)}" placeholder="Например, Вкусно и точка — декабрь" autocomplete="off"></label>
    <h2>Шапка сметы (необязательно)</h2>
    <div class="grid2">${HEAD.map(([k,en,rus])=>`<label class="field"><span>${esc(en)} · ${esc(rus)}</span><input data-h="${k}" value="${esc(h[k]||'')}" autocomplete="off"></label>`).join('')}</div>
    <div class="btns"><button class="btn main wide" data-act="savep">${isNew?'Создать':'Сохранить'}</button>
    ${isNew?'':`<button class="btn xl" data-act="export">${isDesktop()?'Скачать Excel':'Выгрузить в Excel'}</button><button class="btn xl" data-act="exportalt">${isDesktop()?'Отправить…':'Скачать файл'}</button><button class="btn" data-act="archp">${p.archived?'Вернуть из архива':'В архив'}</button><button class="btn danger" data-act="delp">Удалить проект</button>`}</div>
    ${isNew?'':'<p class="note">В смету попадут только зелёные столбцы E «Выдано» и F «Перечислено без НДС», комментарии — в столбец K. Остальные ячейки и все формулы шаблона остаются как есть.</p>'}`);
  if(isNew) setTimeout(()=>document.getElementById('f-name')?.focus(),50);
}
function renderEntry(p){
  if(view.draft.kind==='inc') return renderIncEntry(p);
  const d=view.draft, amt=evalExpr(d.expr), tp=d.type==='bank'?'bank':'cash', rate=num(String(d.rate??'').replace(',','.'))||0, g=gross(amt,rate,d.vat);
  const hasOp=/[+\-×÷]/.test(d.expr);
  const row=(lab,inner)=>`<div class="row"><label>${lab}</label>${inner}</div>`;
  const posVal=d.row?`<span class="val pos set" data-act="pos">${esc(posName(p,d.row))}<span class="sub">${esc(posSec(d.row))} · стр. ${d.row}${renamed(p,d.row)?' · переименована':''}</span></span>`:`<span class="val pos" data-act="pos">Выбрать в смете</span>`;
  const body=`<div class="big ${tp==='bank'?'bank':''}" data-act="pad">${money(amt).replace(' ₽','')} ₽</div>
   <div class="expr">${hasOp?esc(d.expr):(amt&&(rate||d.vat)?'в смету пойдёт '+money(g):'')}</div>
   <div class="seg two type" role="tablist" style="margin-top:8px"><button class="cash ${tp==='cash'?'on':''}" data-type="cash" role="tab">Выдано</button><button class="bank ${tp==='bank'?'on':''}" data-type="bank" role="tab">Перечислено без НДС</button></div>
   <div class="rows">
   ${row('Позиция',posVal+'<span class="chev">›</span>')}
   ${d.row?`<div style="display:flex;justify-content:flex-end;padding:6px 0"><button class="pill" data-act="rename"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg><span>Название строки в смете</span></button></div>`:''}
   ${taxRows(d,row)}
   ${amt&&(rate||d.vat)?`<p class="small muted" style="margin:8px 0">В смету: ${money(amt)} / (1 − ${rate}%)${d.vat?' × 1,05':''} = <b style="color:var(--ink)">${money(g)}</b></p>`:''}
   ${row('Дата',`<span class="val set">${esc(dayName(d.date))}</span><span class="chev">›</span><input type="date" data-f="date" value="${esc(d.date)}">`)}
   ${row('Комментарий',`<input data-f="comment" value="${esc(d.comment)}" placeholder="Попадёт в столбец K">`)}
   </div>
   ${d.id?`<div class="btns" style="margin-top:16px"><button class="btn danger wide" data-act="delentry">Удалить запись</button></div>`:''}
   ${view.showPad?`<div style="height:300px"></div>`:''}`;
  const padHtml=view.showPad?`<div class="pad">${['7','8','9','÷','4','5','6','×','1','2','3','−',',','0','⌫','+'].map(k=>`<button data-k="${k}" class="${'÷×−+'.includes(k)?'op':''}" aria-label="${k==='⌫'?'Стереть':k}">${k}</button>`).join('')}</div>`:'';
  shell(d.id?'Расход':'Новый расход',`<button class="ib" data-act="cancel" aria-label="Закрыть">✕</button>`,'',body,
   `<div class="bar"><div class="in" style="flex-direction:column;gap:0;align-items:stretch">${padHtml}<div style="display:flex;gap:12px;align-items:center;padding-top:10px">
   <button class="save ${tp==='bank'?'bank':''}" data-act="saveentry" ${amt>0?'':'disabled'}>${!d.row&&amt>0?'Выберите позицию':'Сохранить'}</button></div></div></div>`);
  if(view.focus){const el=$app.querySelector(`[data-f="${view.focus}"]`);if(el){el.focus();const l=el.value.length;try{el.setSelectionRange(l,l)}catch(e){}}}
}
function posListHtml(p,q){
  q=(q||'').trim().toLowerCase();const cur=view.draft&&view.draft.row,m=rowSums(p);
  const item=r=>{const x=POS[r],free=!x.n,nm=posName(p,r),g=m[r];
    return `<button class="item ${cur===r?'cur':''}" data-pos="${r}"><div class="t"><div class="wrap ${free&&!p.rowNames?.[r]?'free':''}">${esc(nm)}${p.rowNames?.[r]&&(free||renamed(p,r))?' <span class="small muted">(своё название)</span>':''}</div>${g?`<div class="small muted">уже ${money(g.cash+g.bank)}</div>`:''}${q?`<div class="small muted">${esc(SECS[x.s])}</div>`:''}</div><span class="rn">${r}</span></button>`};
  if(q){const hits=TPL.positions.filter(x=>posName(p,x.r).toLowerCase().includes(q)||SECS[x.s].toLowerCase().includes(q)||String(x.r)===q);
    return hits.length?`<div class="list">${hits.map(x=>item(x.r)).join('')}</div>`:`<div class="empty">Ничего не нашлось. Можно выбрать «Свободную строку» в нужном разделе и дать ей своё название.</div>`}
  const rec=recentRows(p).slice(0,6);
  return (rec.length?`<h2>Недавние</h2><div class="list">${rec.map(item).join('')}</div>`:'')+
    SECS.map((s,i)=>`<h2>${esc(s)}</h2><div class="list">${TPL.positions.filter(x=>x.s===i).map(x=>item(x.r)).join('')}</div>`).join('');
}
function sheetHtml(){
  const p=P[view.pid],s=view.sheet;
  if(s==='pos') return `<div class="sheet" data-act="closesheet"><div class="box tall"><h3>Позиция в смете</h3><input class="search" id="pos-q" type="search" placeholder="Поиск: такси, буфет, 2й режиссёр…" autocomplete="off" value="${esc(view.q||'')}"><div class="scroll" id="pos-list">${posListHtml(p,view.q)}</div></div></div>`;
  if(s==='rowname'){const r=view.rowPick,orig=POS[r]&&POS[r].n;return `<div class="sheet" data-act="closesheet"><div class="box"><h3>${orig?'Строка '+r:'Свободная строка '+r}</h3><p class="hint">Раздел «${esc(posSec(r))}». Название попадёт в столбец B этой строки сметы (только в этом проекте).${orig?' В шаблоне: «'+esc(orig)+'».':''}</p>
    <label class="field"><span>Название позиции</span><input id="rn-name" value="${esc(p.rowNames?.[r]||orig||'')}" placeholder="Например, Бензин" autocomplete="off"></label>
    <div class="btns"><button class="btn" data-act="closesheet">Отмена</button><button class="btn main" data-act="rnok">Готово</button>${orig&&renamed(p,r)?'<button class="btn wide" data-act="rnreset">Вернуть название из шаблона</button>':''}</div></div></div>`}
  if(s==='bkintro') return `<div class="sheet"><div class="box"><h3>Куда сохранять резервную копию</h3>
   <p class="small muted" style="margin:0 4px 10px">Записи хранятся только на этом телефоне. Чтобы ничего не потерять, приложение будет напоминать обновить копию, когда появились новые записи (не чаще раза в 3 часа). Копия — один файл в одном и том же месте.</p>
   <ol class="steps"><li>Нажмите «Сохранить копию» — сейчас или позже по напоминанию.</li><li>В меню выберите <b>«Сохранить в Файлы»</b>.</li><li>Выберите место, например <b>iCloud Drive</b>, и создайте папку «Коровин и Тихомиров».</li><li>В следующие разы выбирайте ту же папку и нажимайте <b>«Заменить»</b> — там всегда будет одна актуальная копия.</li></ol>
   <p class="small muted" style="margin:0 4px 12px">Восстановить данные можно кнопкой «Восстановить» на главном экране.</p>
   <div class="btns"><button class="btn" data-act="bkok">Понятно</button><button class="btn inc" data-act="bkfirst">Сохранить копию</button></div></div></div>`;
  if(s==='confirm') return `<div class="sheet" data-act="closesheet"><div class="box"><h3>${esc(view.confirm.text)}</h3><div class="btns"><button class="btn" data-act="closesheet">Отмена</button><button class="btn danger" data-act="confirmyes">Удалить</button></div></div></div>`;
  return '';
}

/* ---------- действия ---------- */
function openDraft(x,row,kind){
  if(kind==='inc'||(x&&x.source!==undefined&&x.net!==undefined)){view.draft=x?{...x,kind:'inc',expr:String(x.net??'').replace('.',','),rate:x.rate??''}:{kind:'inc',expr:'',source:'',rate:localStorage.getItem('kt.rate')??'',vat:localStorage.getItem('kt.vat')==='1',date:today()};view.showPad=!x;view.focus=null;render();window.scrollTo(0,0);return}
  view.draft=x?{...x,expr:String(x.amount??'').replace('.',',')}:{expr:'',rate:'',vat:false,row:row||null,type:localStorage.getItem(LS_TYPE)==='bank'?'bank':'cash',date:today(),comment:''};
  if(!x&&row)prefillTax(P[view.pid],row);
  view.showPad=!x; view.focus=null; render(); window.scrollTo(0,0)}
function saveEntry(){
  const p=P[view.pid],d=view.draft,amt=evalExpr(d.expr),t=Date.now();
  if(!(amt>0)){toast('Введите сумму');return}
  if(d.kind==='inc'){const rate=num(String(d.rate).replace(',','.'))||0;if(rate>=100){toast('Налог должен быть меньше 100%');return}
    const x={id:d.id||uid(),source:(d.source||'').trim(),net:amt,rate,vat:!!d.vat,date:d.date||today(),t:d.t||t};
    p.incomes=(p.incomes||[]).filter(i=>i.id!==x.id).concat(x);try{localStorage.setItem('kt.rate',String(rate));localStorage.setItem('kt.vat',x.vat?'1':'0')}catch(e){}
    save(p.id);view.draft=null;render();toast(incomeGroups(p).length>INC_SLOTS?'Сохранено. Источников больше '+INC_SLOTS+' — лишние не попадут в смету':'Сохранено');return}
  if(!d.row){view.sheet='pos';view.q='';render();setTimeout(()=>document.getElementById('pos-q')?.focus(),60);return}
  const rate=num(String(d.rate??'').replace(',','.'))||0;if(rate>=100){toast('Налог должен быть меньше 100%');return}
  const x={id:d.id||uid(),row:d.row,type:d.type==='bank'?'bank':'cash',amount:amt,rate,vat:!!d.vat,date:d.date||today(),comment:(d.comment||'').trim(),t:d.t||t};
  p.expenses=(p.expenses||[]).filter(i=>i.id!==x.id).concat(x);
  try{localStorage.setItem(LS_TYPE,x.type)}catch(e){}
  save(p.id); view.draft=null; render(); toast('Сохранено');
}
async function exportXlsx(p,mode){
  try{
    toast('Готовлю Excel…');
    const bytes=await buildReport(TPL,p,JSZip);
    const name=`Смета ${p.name.replace(/[\\/:*?"<>|]/g,' ').trim()} ${ru(today())}.xlsx`;
    await shareFile(name,new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',mode||(isDesktop()?'download':'share'));
    if((mode||(isDesktop()?'download':'share'))==='download')toast('Файл сохранён в «Загрузки»');
  }catch(e){ toast('Не получилось выгрузить: '+(e&&(e.message||e.code)||'ошибка')) }
}
function pickRow(r){const p=P[view.pid];
  if(isFree(r)){view.rowPick=r;view.sheet='rowname';render();setTimeout(()=>{const el=document.getElementById('rn-name');if(el){el.focus();el.select()}},60);return}
  view.draft.row=r;prefillTax(p,r);view.sheet=null;view.q='';render()}
function prefillTax(p,r){const d=view.draft;if(d.id||String(d.rate??'')!==''||d.vat)return;const prev=(p.expenses||[]).filter(x=>x.row===r).sort((a,b)=>(b.t||0)-(a.t||0))[0];if(prev&&(prev.rate||prev.vat)){d.rate=prev.rate||'';d.vat=!!prev.vat}}
$app.addEventListener('click',e=>{
  const t=e.target.closest('[data-act],[data-open],[data-edit],[data-k],[data-pos],[data-type],[data-addpos],[data-pick]');if(!t)return;
  if(t.classList.contains('sheet')&&e.target!==t)return;
  const p=P[view.pid],a=t.dataset.act;
  if(t.dataset.open){view.tab='log';view.name='project';view.pid=t.dataset.open;render();window.scrollTo(0,0);return}
  if(t.dataset.edit){const x=(p.expenses||[]).find(i=>i.id===t.dataset.edit);if(x){openDraft(x);return}const y=(p.incomes||[]).find(i=>i.id===t.dataset.edit);if(y)openDraft(y,null,'inc');return}
  if(t.dataset.pick){view.draft[t.dataset.pick]=t.dataset.v;view.focus=null;render();return}
  if(t.dataset.addpos){openDraft(null,+t.dataset.addpos);return}
  if(t.dataset.pos){pickRow(+t.dataset.pos);return}
  if(t.dataset.type){view.draft.type=t.dataset.type;render();return}
  if(t.dataset.k!=null){const k=t.dataset.k,d=view.draft;
    if(k==='⌫')d.expr=d.expr.slice(0,-1);
    else if('÷×−+'.includes(k)){const op=k==='−'?'-':k;if(!d.expr)return;d.expr=/[+\-×÷]$/.test(d.expr)?d.expr.slice(0,-1)+op:d.expr+op}
    else if(k===','){const last=d.expr.split(/[+\-×÷]/).pop();if(!last.includes(','))d.expr+=(last?'':'0')+','}
    else{const last=d.expr.split(/[+\-×÷]/).pop();if(last.length<10)d.expr+=k}
    view.focus=null;render();return}
  switch(a){
    case'home':view.name='home';view.pid=null;render();break;
    case'back':view.name='project';render();break;
    case'arch':view.arch=!view.arch;render();break;
    case'newp':view.name='edit';view.pid=null;render();break;
    case'editp':view.name='edit';render();break;
    case'savep':{const name=document.getElementById('f-name').value.trim();if(!name){toast('Введите название проекта');return}
      const head={};$app.querySelectorAll('[data-h]').forEach(i=>{const v=i.value.trim();if(v)head[i.dataset.h]=v});
      if(p){Object.assign(p,{name,head})}else{const id='p-'+uid();P[id]={id,name,head,rowNames:{},expenses:[],created:Date.now()};view.pid=id}
      save(view.pid);view.name='project';render();break}
    case'archp':p.archived=!p.archived;save(p.id);view.name='home';render();break;
    case'delp':view.sheet='confirm';view.confirm={text:`Удалить проект «${p.name}» со всеми записями?`,run:()=>{delete P[p.id];persistLocal();view.name='home';view.pid=null}};render();break;
    case'delentry':view.sheet='confirm';view.confirm={text:'Удалить эту запись?',run:()=>{const id=view.draft.id;p.expenses=(p.expenses||[]).filter(x=>x.id!==id);p.incomes=(p.incomes||[]).filter(x=>x.id!==id);save(p.id);view.draft=null}};render();break;
    case'confirmyes':{const r=view.confirm.run;view.sheet=null;r();render();break}
    case'closesheet':{view.sheet=view.sheet==='rowname'&&view.draft&&view.draft.row!==view.rowPick?'pos':null;const y=window.scrollY;render();window.scrollTo(0,y);break}
    case'rnok':{const nm=document.getElementById('rn-name').value.trim();if(!nm){toast('Введите название');return}
      p.rowNames=p.rowNames||{};if(POS[view.rowPick]&&nm===POS[view.rowPick].n)delete p.rowNames[view.rowPick];else p.rowNames[view.rowPick]=nm;save(p.id);view.draft.row=view.rowPick;view.sheet=null;view.q='';render();break}
    case'newexp':openDraft();break;
    case'tablog':view.tab='log';render();break;
    case'tabpos':view.tab='pos';render();break;
    case'tabinc':view.tab='inc';render();break;
    case'newinc':openDraft(null,null,'inc');break;
    case'rename':view.rowPick=view.draft.row;view.sheet='rowname';render();setTimeout(()=>{const el=document.getElementById('rn-name');if(el){el.focus();el.select()}},60);break;
    case'rnreset':{delete p.rowNames[view.rowPick];save(p.id);view.sheet=null;render();break}
    case'pos':view.sheet='pos';view.q='';document.activeElement?.blur();render();{const cur=document.querySelector('#pos-list .item.cur');if(cur)cur.scrollIntoView({block:'center'})}break;
    case'export':exportXlsx(p);break;
    case'exportalt':exportXlsx(p,isDesktop()?'share':'download');break;
    case'backup':doBackup();break;
    case'bkfirst':BK.seen=1;bkSave();view.sheet=null;render();doBackup();break;
    case'bkok':BK.seen=1;bkSave();view.sheet=null;render();break;
    case'restore':document.getElementById('restore').click();break;
    case'cancel':view.draft=null;render();break;
    case'pad':view.showPad=true;view.focus=null;document.activeElement?.blur();render();break;
    case'saveentry':saveEntry();break;
    case'vat':view.draft.vat=!view.draft.vat;render();break;
  }
});
$app.addEventListener('focusin',e=>{const f=e.target.dataset?.f;if(!f||!view.draft||f==='date')return;
  if(view.showPad||(view.focus!==f&&f==='source')){view.showPad=false;view.focus=f;render()}});
$app.addEventListener('input',e=>{
  if(e.target.id==='pos-q'){view.q=e.target.value;const l=document.getElementById('pos-list');if(l){l.innerHTML=posListHtml(P[view.pid],view.q);l.scrollTop=0}return}
  const f=e.target.dataset?.f;if(!f||!view.draft)return;
  view.draft[f]=e.target.value;
  if(f==='date'){if(!e.target.value)view.draft.date=today();render()}
  else if(f==='source'||f==='rate'){view.focus=f;render()}});
$app.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.tagName==='INPUT'){
  if(e.target.id==='rn-name'){e.preventDefault();$app.querySelector('[data-act="rnok"]')?.click();return}
  if(e.target.id==='pos-q'){e.target.blur();return}
  e.target.blur();view.focus=null;if(view.draft&&!view.sheet)render()}});
document.addEventListener('keydown',e=>{if(!view.draft||!view.showPad||view.sheet||e.target.tagName==='INPUT')return;
  const m={'/':'÷','*':'×','-':'−','+':'+','.':',',',':',','Backspace':'⌫'};const k=/^\d$/.test(e.key)?e.key:m[e.key];
  if(k){$app.querySelector(`[data-k="${k}"]`)?.click();e.preventDefault()} else if(e.key==='Enter'){saveEntry()}});
$app.addEventListener('change',async e=>{if(e.target.id!=='restore'||!e.target.files[0])return;
  try{const d=JSON.parse(await e.target.files[0].text());if(!d.projects||d.app!=='kt')throw 0;let n=0;
    for(const k in d.projects){const r=d.projects[k];if(!P[k]||(r.upd||0)>(P[k].upd||0)){P[k]=r;n++}}persistLocal();render();toast('Восстановлено проектов: '+n)}
  catch(err){toast('Это не резервная копия этого приложения')}});
if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
if('serviceWorker' in navigator){const had=!!navigator.serviceWorker.controller;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(had&&!view.draft)location.reload()})}
if(!BK.seen)view.sheet='bkintro';
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&!view.draft&&!view.sheet)render()});
render();
fetch('template.json').then(r=>r.json()).then(t=>{TPL=t;SECS=t.sections;t.positions.forEach(x=>POS[x.r]=x);render()}).catch(()=>{$app.querySelector('main').innerHTML='<div class="empty">Не удалось загрузить шаблон. Откройте приложение один раз с интернетом.</div>'});
}
