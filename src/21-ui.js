const el=id=>document.getElementById(id), root=el('root'), overlay=el('overlay');
const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const link=(action,content,cls='',extra='')=>`<button type="button" data-act="${action}" class="${cls}" ${extra}>${content}</button>`;
const opt=(v,text,selected)=>`<option value="${esc(v)}" ${selected===v?'selected':''}>${esc(text)}</option>`;
const select=(id,title,options,cls='')=>`<label class="select ${cls}"><select id="${id}" aria-label="${title}" title="${title}">${options}</select>${icon('down',14)}</label>`;
const ib=(act,name,title,cls='',size=17,extra='')=>link(act,icon(name,size),'icon-btn '+cls,`aria-label="${esc(title)}" title="${esc(title)}" ${extra}`);
const pill=(label,cls='')=>`<span class="pill ${cls}">${label}</span>`;
const row=(k,v)=>`<div class="row"><span>${k}</span><strong>${v}</strong></div>`;
const empty=(msg,more='')=>`<div class="empty">${icon('search',24)}<b>${msg}</b>${more}</div>`;
const keyName='tide.oncall.v3';
function initStore(){return {v:SAVE_VERSION,current:1,games:[game()],records:[]}}
let saved=true, storageWarning='', store=initStore();
try{
  const last=localStorage.getItem(keyName);
  if(last)store=decode(last);
}catch(e){saved=false;storageWarning='存档无法读取，已用新练习启动。可在更多菜单导入备份。'}
let g=store.games.find(item=>item.id===store.current);
const blankFilters=()=>({q:'',level:'',service:'',rid:'',period:'',page:0});
function freshUI(){
  return {panel:'overview',span:20,scope:'all',metric:'err',spot:null,filters:blankFilters(),rid:null,expanded:true,
    selected:null,modal:'',gallery:'all',pop:'',cmd:'',speed:1,focusSpan:null,showHint:0};
}
let ui=freshUI(),sim,c,f,requests=[],timer=null,toastHandle,previousFocus=null,commandHistory=[],historyIndex=0;
function persist(){
  try{localStorage.setItem(keyName,JSON.stringify(store));saved=true}catch(e){saved=false}
}
function refreshData(){
  sim=simulate(g);c=sim.c;
  if(ui.spot!=null)ui.spot=clamp(ui.spot,FIRST,g.t);
  f=sim.at(ui.spot??g.t);
  requests=sampleWindow(g,sim,windowStart(),f.t,ui.scope);
}
function windowStart(){return Math.max(FIRST,f.t-ui.span+1)}
function toast(msg){
  clearTimeout(toastHandle);
  let bar=el('toast');
  (overlay.open?overlay:document.body).appendChild(bar);
  bar.textContent=msg;bar.className='show';
  toastHandle=setTimeout(()=>bar.className='',3400);
}
function pause(){clearInterval(timer);timer=null}
function statusText(){
  if(g.closed)return '已交班';
  if(sim.last.health)return g.confirmed!=null?'已恢复':'观察中';
  return g.ops.length?'处置中':'告警中';
}
function header(){
  return `<header class="top"><div class="max topinner">
    <div class="brand">${brandArt}<b>值班现场</b><span>本地演练</span></div>
    <nav aria-label="主导航">${link('home',icon('desk',18)+'排障台','selected')}${link('gallery',icon('grid',17)+'事件库')}${link('records',icon('stats',17)+'训练记录')}</nav>
    <div class="right header-extra">
      ${link('storage',icon(saved?'cloud':'alert')+'<span>'+(saved?'进度已保存':'仅本次保留')+'</span>','save-state', 'title="本地存档与备份"')}
      ${link('query',icon('prompt',17)+'<span>查询</span><kbd>⌘ K</kbd>','cmd-btn','aria-label="打开查询面板"')}
      ${ib('help','help','演练帮助与快捷键','top-help',21)}
    </div></div></header>`;
}
function incident(){
  const cur=sim.last;
  return `<div class="incident">
    <div class="subject">
      <div class="eyebrow">${pill(c.severity+' · '+statusText(),cur.health?'ok':'bad')}<span class="mono">${codeOf(c.id)}</span><i></i>潮汐票务<span class="divider">/</span>${c.page}<i></i>${levels[c.tier]}</div>
      <h1>${c.title}</h1>
      <p>${c.brief}<strong class="inline-damage">当前每秒约 ${num(round(cur.m.views.all.loss))} 次受影响</strong></p>
    </div>
    <div class="controls">
      <div class="clockline">${icon('clock',16)} 剩余 <strong class="mono">${mmss((c.limit-g.t)*TICK)}</strong><i></i>${icon('battery',18)} 操作点 <b>${c.budget-costOf(g)}<span> / ${c.budget}</span></b></div>
      <div class="control-buttons">${g.closed?link('review',icon('note')+'本局复盘','')+link('restart',icon('rewind')+'重练',''):`
        ${link('play',icon(timer?'pause':'play',15)+(timer?'暂停':'运行'),timer?'pause':'','title="空格切换运行和暂停"')}
        ${link('advance:1',icon('right',15)+'15s','','title="推进一个采样点"')}
        ${link('advance:2',icon('fast',15)+'30s','','title="快进 30 秒"')}
        `}${ib('more','more','更多操作、速度与重开','',19)}
      </div>
    </div>
  </div>`;
}
function clockTools(){
  const pos=ui.spot==null;
  return `<div class="tools-top">
    <h2>${icon('pulse',20)}业务影响</h2>
    ${link('time',`<span class="live ${pos?'':'past'}"></span>${pos?timer?'运行':'暂停':'回看'} <span class="mono">${stamp(c,f.t)}</span>`,'time-select','title="回看时间点"')}
    <div class="right filters-top">
      ${select('scope','选择实例',scopes.map(s=>opt(s,scopeName(c,s),ui.scope)).join(''))}
      ${select('span','选择时间窗',[[4,'近 1 分钟'],[12,'近 3 分钟'],[20,'近 5 分钟'],[40,'近 10 分钟'],[100,'全程']].map(([n,label])=>opt(n,label,ui.span)).join(''))}
      ${ib('expand',ui.expanded?'up':'down',ui.expanded?'收起趋势图':'展开趋势图')}
    </div>
  </div>`;
}
function reference(k){
  let sum=0,n=0;
  for(const frame of sim.frames){
    if(frame.t>=ONSET-1)break;
    const val=point(frame,ui.scope,k);
    if(val!=null){sum+=val;n++}
  }
  return round(sum/Math.max(n,1),seriesInfo[k][2]);
}
function metricText(n,k){
  return n===null?'—':num(round(n,seriesInfo[k][2]));
}
function metricCard(k){
  const [name,unit]=seriesInfo[k], n=point(f,ui.scope,k), ref=reference(k), diff=n-ref;
  const warn=n!=null&&(k==='q'?Math.abs(diff)>ref*.12:k==='good'?diff< -ref*.06:diff>Math.max(.2,ref*.25));
  const change=k==='err'?round(diff,2)+' pp':(diff>0?'+':'')+round(diff*100/Math.max(ref,1),1)+'%';
  return link('metric:'+k,`<span class="metric-name">${name}${warn?'<span class="arrowmark" title="偏离基线">'+(diff>0?'↗':'↘')+'</span>':''}</span>
    <span class="metric-value">${metricText(n,k)} <small>${unit}</small></span>
    <span class="metric-ref">基线 ${metricText(ref,k)}${unit==='%'?'%':''}${warn&&k==='err'?'<em>+'+change+'</em>':''}</span>`,
    'metric '+(ui.metric===k?'active ':'')+(warn?'warn':''),`aria-label="查看${name}趋势" aria-pressed="${ui.metric===k}"`);
}
function chartGeometry(){
  const k=ui.metric, samples=sim.frames.filter(r=>r.t>=windowStart()&&r.t<=f.t);
  const values=samples.map(r=>point(r,ui.scope,k));
  const ref=reference(k);
  const high=Math.max(...values.filter(n=>n!=null),ref,.01);
  let step=Math.pow(10,Math.floor(Math.log10(high/3)));
  const ratio=high/3/step;
  step*=[1,1.25,1.5,2,2.5,3,4,5,6,8,10,12,15].find(x=>ratio*1.07<=x)||15;
  const top=step*3, W=800,H=128;
  const x=i=>round(W*(samples.length===1?1:i/(samples.length-1)),2);
  const y=n=>round(H-H*n/top,2);
  return {samples,values,step,ref,top,W,H,x,y};
}
function plot(){
  const k=ui.metric,[name,unit]=seriesInfo[k],{samples,values,step,ref,top,W,H,x,y}=chartGeometry();
  const color=k==='err'?'#e65343':'#07887d';
  let segments=[],current=[];
  for(let i=0;i<samples.length;i++){
    if(values[i]==null){if(current.length)segments.push(current);current=[]}
    else current.push([x(i),y(values[i])]);
  }
  if(current.length)segments.push(current);
  const last=samples.length-1;
  let markers=[{t:ONSET-1,name:'变更',cls:'change'},{t:0,name:'告警',cls:'alarm'},...g.ops.map(o=>({t:o.end,name:o.undo?'撤回':o.blocked?'拦截':'处置',cls:'action'}))];
  const marks=[];
  for(const event of markers.reverse()){
    const index=samples.findIndex(s=>s.t===event.t);
    if(index<0)continue;
    const left=x(index)/W*100;
    if(marks.some(m=>Math.abs(m.left-left)<(window.innerWidth<600?21:12)))continue;
    marks.push({...event,left});
  }
  const metricOptions=Object.entries(seriesInfo).map(([v,[label]])=>opt(v,label,ui.metric)).join('');
  return `<div class="plot">
    <div class="plot-legend">${select('series','趋势指标',metricOptions,'bare')} <small>${unit}</small><span class="legend-dash"></span>基线 ${metricText(ref,k)} ${unit}
    <span class="right">${link('compare',icon('stats',14)+'对照','mini')}${link('time',icon('rewind',14)+'回看','mini')}${ib('sampling','info','采样与统计口径','',15)}</span></div>
    <div id="chart" role="slider" tabindex="0" aria-label="${name}，用左右方向键检查采样，回车回看" aria-valuemin="0" aria-valuemax="${last}" aria-valuenow="${last}">
    ${[0,1,2,3].map(i=>`<span class="y-axis" style="bottom:${i/3*100}%">${num(round(i*step,3))}</span><i class="gridline" style="bottom:${i/3*100}%"></i>`).join('')}
    ${marks.map(event=>`<div class="marker ${event.cls}" style="left:${event.left}%"><span style="transform:translateX(${event.left>93?'-100':event.left<7?'0':'-50'}%)">${event.name}</span></div>`).join('')}
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
    <defs><linearGradient id="fill" x1="0" x2="0" y1="0" y2="1"><stop stop-color="${color}" stop-opacity=".19"/><stop offset="1" stop-color="${color}" stop-opacity=".018"/></linearGradient></defs>
    <path d="M0 ${y(ref)}H${W}" stroke="#83929f" stroke-dasharray="5 4" fill="none" vector-effect="non-scaling-stroke"/>
    ${segments.map(seg=>{
      const line='M'+seg.map(a=>a.join(',')).join(' L');
      return `<path d="${line} L${seg[seg.length-1][0]},${H} L${seg[0][0]},${H}Z" fill="url(#fill)"/><path d="${line}" stroke="${color}" stroke-width="2.4" fill="none" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"/>`
    }).join('')}</svg>
    ${values[last]!=null?`<span class="plot-dot" style="background:${color};top:${y(values[last])/H*100}%"></span>`:''}
    ${values.every(a=>a===null)?'<span class="no-data">无受理样本 · 本窗空缺</span>':''}
    ${[...new Set((window.innerWidth<600?[0,.5,1]:[0,.25,.5,.75,1]).map(p=>Math.round(last*p)))].map(i=>`<span class="x-axis" style="left:${x(i)/W*100}%;transform:translateX(${i===last?-100:i===0?0:-50}%)">${stamp(c,samples[i].t)}</span>`).join('')}
    <div id="cross" hidden><div id="tooltip"></div></div>
    </div>
  </div>`;
}
function pointHover(i){
  const chart=el('chart');if(!chart)return;
  const {samples,values,x,W}=chartGeometry();
  i=clamp(i,0,samples.length-1);
  chart.setAttribute('aria-valuenow',i);
  const bar=el('cross'),tip=el('tooltip'),left=x(i)/W*100;
  bar.hidden=false;bar.style.left=left+'%';tip.className=left>55?'left':'';
  const k=ui.metric;
  const text=stamp(c,samples[i].t)+'  '+seriesInfo[k][0]+' '+metricText(values[i],k)+' '+seriesInfo[k][1];
  chart.setAttribute('aria-valuetext',text);
  tip.textContent=text;
}
function metrics(){
  const pane=ui.expanded;
  return `<section class="card signals ${pane?'':'compact'}">
    ${clockTools()}
    <div class="metrics">${['err','p95','q','good'].map(metricCard).join('')}</div>
    ${pane?plot():''}
    ${ui.spot!=null?`<div class="history-bar">${icon('rewind')}回看 ${stamp(c,f.t)} · 处置已锁定 ${link('live','返回当前','mini')}</div>`:''}
  </section>`;
}
function pinBtn(pin,name){
  const sel=g.pins.find(p=>p.k===pin.k);
  const picked=sel&&sel.t===pin.t&&sel.s===pin.s&&sel.i===pin.i&&sel.sample===pin.sample;
  const label=g.closed?'已交班 · 只读':(picked?'移除':sel?'替换':'标记')+'证据 · '+name;
  return ib(['pin',pin.k,pin.t,pin.s,pin.sample??'',pin.i??''].join(':'),'pin',label,'pin '+(picked?'pinned':''),17,'aria-pressed="'+!!picked+'"'+(g.closed?' disabled':''));
}
function observation(k,customCls=''){
  const [value,detail]=facts(c,f,ui.scope)[k];
  return `<div class="fact ${customCls}" data-fact="${k}">
    <div class="fact-main"><span>${labels[k]}</span><b>${esc(value)}</b><small>${esc(detail)}</small></div>${pinBtn({k,t:f.t,s:ui.scope},labels[k])}</div>`;
}
function guideTitle(){
  if(g.closed)return ['复查现场','本局已交班，可回看采样与处置。'];
  if(g.confirmed!==null)return ['提交复盘','写下影响、处置和验证依据，再交班。'];
  if(sim.last.health)return ['观察恢复','让所有关键指标保持稳定，再确认恢复。'];
  if(g.ops.length)return ['核对处置效果','对比当前与告警，撤回临时措施。'];
  if(g.pins.length>=4&&new Set(g.pins.map(p=>panelOf(p.k))).size>=3&&g.guess.length)return ['选择处置措施','看清耗时和副作用，优先保护用户。'];
  if(g.pins.length>=4&&new Set(g.pins.map(p=>panelOf(p.k))).size<3)return ['扩大取证范围','从三个不同面板寻找能相互印证的记录。'];
  if(g.pins.length>=2&&!g.guess.length)return ['提出假设','选择可能的原因，再主动寻找反证。'];
  return ['收集现场证据','从不同面板标记线索，也要找反证。'];
}
function notebook(mobile=false){
  const [title,desc]=guideTitle(),cur=sim.last;
  const collected=g.pins.length,selected=g.guess.length,channels=new Set(g.pins.map(p=>panelOf(p.k))).size;
  const list=g.pins.map((p,i)=>{
    const d=pinData(g,sim,p);
    return `<div class="pinned-item">${link('inspect:'+i,icon(d.panel,16)+'<span>'+esc(d.title)+'</span>','','title="'+esc(d.value)+'"')}${g.closed?'':ib('unpin:'+i,'close','移除 '+d.title,'',14)}</div>`;
  }).join('');
  return `<div class="rail-content ${mobile?'mobile-note':''}">
    <div class="card rail-card">
      <div class="guide-art">${beaconArt()}
       <div class="guide-copy">${link('mode',modes[g.mode]+icon('down',14),'mode-btn')}<div class="step-title">${g.closed||g.mode==='guide'?title:'当班任务'}</div>
        <p>${g.closed||g.mode==='guide'?desc:'定位原因，恢复服务并交班。'}</p></div>
      </div>
      <div class="notebook">
        <div class="rail-head"><h2>${icon('note',19)}调查笔记</h2>${g.closed?pill('只读'):g.mode==='exam'?pill('无提示'):link('hint',icon('bulb',15)+'提示 '+g.hints+'/3','hint-btn')}</div>
        <section><div class="rail-label">待验证假设 <span>${selected}/${c.answers.length}</span>${selected&&!g.closed?link('guess','修改','right mini'):''}</div>
          ${selected?link('guess',g.guess.map(i=>'<span>'+icon('target',15)+esc(c.suspects[i])+'</span>').join(''),'choices pinned-choice'):link('guess',icon('plus',16)+'选择假设','choices')}
        </section>
        <section><div class="rail-label">已标记证据 <span>${collected}/6${collected?' · '+channels+' 个面板':''}</span>${collected?link('pins','展开','mini right'):''}</div>
          ${list||`<div class="pin-help">${icon('pin',18)}<span>点击观测项旁的图钉，记录至少 3 个来源的证据和 1 条反证。</span></div>`}
        </section>
        <div class="action-stack">${g.closed?link('review',icon('note')+'本局复盘','primary full')+link('restart','重新演练','secondary full'):`
         ${link('actions',icon('tools',18)+'处置台'+icon('arrow',18),'primary full','title="选择并执行模拟措施"')}
         ${link('restore',icon('verified',17)+(g.confirmed===null?'验证恢复与复盘':'完成复盘'),'secondary full')}`}
        </div>
        ${g.ops.length?`<div class="health-note">稳定观察 ${Math.min(c.observe,cur.streak)*TICK} / ${c.observe*TICK}s <progress value="${cur.streak}" max="${c.observe}"></progress></div>`:''}
      </div>
    </div>
    <div class="card loss-card">
      <div class="rail-head"><h3>用户影响</h3>${link('events','时间线'+icon('right',14),'mini')}</div>
      <strong>${num(cur.impact)} <small>次</small></strong><p>告警前后累计受影响 · 接班后 +${num(cur.incident)}</p>
    </div>
    ${g.closed?link('review','重访复盘','muted-link'):link('quit','提前交班','muted-link')}
  </div>`;
}
function panelBar(){
  return `<div class="tabs" role="navigation" aria-label="观测面板">${Object.entries(panels).map(([key,title])=>link('tab:'+key,icon(key,16)+title,ui.panel===key?'active':'',`aria-pressed="${ui.panel===key}"`)).join('')}</div>`;
}
function render(save=false){
  const prev=document.activeElement,focusKey=prev?.dataset.act,focusedId=prev?.id;
  const shown=overlay.open;
  refreshData();
  if(save)persist();
  root.innerHTML=header()+`<main class="max">${incident()}<div class="layout">
    <div class="workspace">${metrics()}<section id="observations" class="card observations">${panelBar()}<div id="data-pane">${panelBody()}</div></section></div>
    <aside>${notebook()}</aside>
    </div>
    <div class="mobile-bar">${link('notebook',icon('note')+'调查笔记 · '+g.pins.length,'secondary')}${g.closed?link('review',icon('note')+'复盘','primary')+link('restart','重练','secondary'):link('actions',icon('tools')+'处置台','primary')+link('restore','验证恢复','secondary')}</div>
    <footer>${icon('verified',15)}虚构数据 · 本地演练 · 每 15 秒采样一次 <span>潮汐票务 / 游戏内操作仅改变本局</span></footer>
    </main>`;
  if(!shown){
    if(focusKey)root.querySelector('[data-act="'+CSS.escape(focusKey)+'"]')?.focus({preventScroll:true});
    else if(focusedId&&root.contains(el(focusedId)))el(focusedId)?.focus({preventScroll:true});
  }
}

