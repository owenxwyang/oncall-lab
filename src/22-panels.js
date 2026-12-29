function topology(){
  const {m}=f,v=m.views[ui.scope];
  const node=(name,target,key,detail,hot=false)=>link('tab:'+target,icon(key,18)+'<span><b>'+name+'</b><small>'+detail+'</small></span>','node '+(hot?'hot':''));
  const liveSamples=requests.filter(r=>r.t===f.t), r=liveSamples.find(r=>r.special)||liveSamples[0];
  const remote=m.kind==='tx'||m.kind==='retry'||m.kind==='cache';
  const peer=m.kind==='cache'?'inventory':m.dep;
  const call=r?.spans.find(sp=>sp.svc===peer);
  const downstream=remote?link('peer:'+peer,icon('traces',18)+`<span><b>${peer}</b><small>${call?'采样 '+num(call.dur)+' ms':'本点未采到'}</small></span>`,'node '+(call?.dur>300?'hot':'')):'';
  const samples=r?`<div class="timing-sample">
   <div><span>${icon('traces',15)}${link('trace:'+r.rid,'请求 '+r.rid+icon('right',13),'mini')}</span><b>总耗时 ${num(r.elapsed)} ms</b></div>
   <div class="timing-bar" role="img" aria-label="读取请求、应用处理与写回响应的耗时比例">${[r.spans[1],r.spans[2],r.spans.at(-1)].map(sp=>`<i style="width:${100*sp.dur/r.elapsed}%"></i>`).join('')}</div>
   <div class="timing-legend">${[r.spans[1],r.spans[2],r.spans.at(-1)].map((sp,i)=>`<span>${['读取','应用','写回'][i]} ${num(sp.dur)} ms</span>`).join('')}</div></div>`:'';
  return `<div class="sub-head"><h3>服务拓扑</h3><small>箭头指向下游 · 点击节点检查</small></div>
    <div class="topology">
      ${node('edge','traces','server',num(v.q)+' 次/s')}
      <span class="pipe"></span>
      ${node(c.svc,'jvm','jvm',v.err+'% 失败',v.err>1)}
      <div class="branches ${remote?'four':''}">
        ${node('redis','cache','cache',m.hit===null?'无访问':m.hit+'% 命中',m.hit!=null&&m.hit<90)}
        ${node('mysql','db','db','P95 '+m.dbP95+' ms',m.dbP95>100)}
        ${node('broker','mq','mq',num(m.ready+m.unacked)+' 条在队',m.ready+m.unacked>200)}
        ${downstream}
      </div>
    </div>
    ${samples}
    <div class="sub-head"><h3>值班交接</h3>${link('daily','前一日简报'+icon('right',14),'mini')}</div>
    <div class="event-row"><span class="event-time">${stamp(c,ONSET-1)}</span><span class="event-type">变更</span>${esc(c.change)}</div>
    ${c.id===20?`<div class="event-row"><span class="event-time">${stamp(c,ONSET)}</span><span class="event-type danger-text">预警</span>规则读取 P95 越过基线</div><div class="event-row"><span class="event-time">${stamp(c,ONSET+4)}</span><span class="event-type danger-text">预警</span>激活回执等待量开始持续上升</div>`:''}
    <div class="event-row"><span class="event-time">${stamp(c,0)}</span><span class="event-type danger-text">告警</span>${c.brief}</div>`;
}
function panelIntro(text,more=''){
  return `<div class="sub-head"><h3>${text}</h3><small>${more||stamp(c,f.t)+' · '+scopeName(c,ui.scope)}</small></div>`;
}
function panelBody(){
  const p=ui.panel,{m}=f;
  if(p==='overview')return `<div class="fact-grid first-facts">${['traffic','release'].map(k=>observation(k)).join('')}</div>${topology()}
    <div class="fact-grid">${['tail','load','split'].map(k=>observation(k)).join('')}</div>`;
  if(['logs','traces'].includes(p))return eventFilters()+`<div id="results">${resultPane()}</div>`;
  const t={jvm:'运行时 · JDK 21',db:'主库 · InnoDB',cache:'缓存 · Redis',mq:'消息流 · RabbitMQ',pods:'工作负载 · 容器'};
  const charts={jvm:['cpu','old','pause','threadsQ'],db:['dbCPU'],cache:['hit','origin'],mq:['ready','unacked','ackRate'],pods:['throttle','rss']};
  const extra=p==='mq'?`<div class="flow"><span>发布 <b>${m.incoming}</b></span> → <span>投递 <b>${m.delivered}</b></span> → <span>确认 <b>${m.acked}</b></span><span>↩ 重入队 <b>${m.returned}</b></span></div><p class="micro">最近 15 秒内的消息条数。重入队会从 unacked 转回 ready，未新增发布。</p>`:
    p==='db'?`<div class="plan"><small>教学执行计划 · 防止把估算当作实测</small><code>${esc(m.query)}<br>└─ ${m.scan>100?'Index range scan':'Index lookup'} · ${esc(m.key)} / 估算检查 ${num(m.estimate)} 行<br>　 └─ 样本扫描 ${num(m.scan)} 行 → 输出 ${m.rows} 行 · ${m.dbP95} ms</code></div>`:
    p==='jvm'?`<div class="bar-group">${[['堆使用',m.heap,m.heapMax],['连接',m.conn,m.connMax],['活跃线程',m.threadBusy,m.threadMax]].map(([name,n,cap])=>`<div><span>${name} ${round(100*n/cap)}%</span><progress max="${cap}" value="${n}"></progress></div>`).join('')}</div>`:
    p==='pods'?`<div class="groups">${scopes.slice(1).map(s=>link('scope:'+s,`<b>${scopeName(c,s)}</b> ${m.views[s].version}<small>${num(m.views[s].q)} 次/s · ${m.views[s].err}% 失败</small>`,s===ui.scope?'chosen':'')).join('')}</div>`:
    `<div class="bar-group">${[['命中',m.hit,100],['内存',m.memory,m.memMax],['Top 1',m.share,100]].map(([name,n,cap])=>`<div><span>${name} ${round(100*n/cap,1)}%</span><progress max="${cap}" value="${n}"></progress></div>`).join('')}</div>`;
  return `${panelIntro(t[p])}<div class="quick-metrics">查看趋势 ${charts[p].map(k=>link('metric:'+k,seriesInfo[k][0]+icon('pulse',14),'chip')).join('')}</div>
    ${extra}<div class="fact-grid">${panelKeys[p].map(k=>observation(k)).join('')}</div>
    <p class="micro">${p==='jvm'?'线程按采样瞬间的状态归组，RUNNABLE 需要结合 CPU 与热点栈判断。':'共享组件展示全服务读数，业务曲线按路由实例筛选。'} ${link('sampling','统计说明','mini')}</p>`;
}
function eventFilters(){
  const fl=ui.filters;
  const services=[...new Set([fl.service,...requests.flatMap(r=>r.spans.map(sp=>sp.svc))].filter(Boolean))];
  return `<div class="event-filters">
    <label class="input-with-icon">${icon('search',16)}<input id="word" value="${esc(fl.q)}" placeholder="关键词或请求 ID" aria-label="搜索日志或链路" maxlength="96"></label>
    ${select('level','严重级别',['','ERROR','WARN','INFO'].map(v=>opt(v,v||'全部级别',fl.level)).join(''))}
    ${select('service','日志服务',['',...services].map(v=>opt(v,v||'全部服务',fl.service)).join(''))}
    ${select('period','故障阶段',[['','全部阶段'],['pre','故障前'],['hit','故障中'],['after','操作后']].map(([v,title])=>opt(v,title,fl.period)).join(''))}
    ${link('resetFilters','重置','mini')}
    </div>`;
}
function filterSpans(r){
  const fl=ui.filters;
  if(fl.rid&&r.rid!==fl.rid)return [];
  if(fl.period){
    const p=r.t<ONSET?'pre':g.ops.length&&r.t>=g.ops[0].end?'after':'hit';
    if(p!==fl.period)return [];
  }
  return r.spans.filter(sp=>(!fl.service||fl.service===sp.svc)&&(!fl.level||fl.level===sp.level)&&
    (!fl.q||[r.rid,r.version,sp.svc,sp.msg,sp.level,scopeName(c,r.scope),clockStr(sp.at,true)].join(' ').toLowerCase().includes(fl.q.toLowerCase().trim())));
}
function resultPane(){
  const list=requests.map(r=>[r,filterSpans(r)]).filter(a=>a[1].length), fl=ui.filters;
  const context=fl.rid?`<div class="filter-tag">同一请求 <code>${fl.rid}</code>${link('resetFilters',icon('close',14)+'取消限定','mini')}</div>`:'';
  if(!list.length)return context+empty('当前窗口没有匹配样本','检查实例、级别和时间条件，或'+link('resetFilters','清空筛选','mini'));
  if(ui.panel==='traces')return context+waterfall(list);
  const logs=list.flatMap(([r,ss])=>ss.map(s=>[r,s])).sort((a,b)=>b[1].at-a[1].at);
  const size=12,total=Math.ceil(logs.length/size),page=clamp(fl.page,0,total-1);
  return context+`<div class="sub-head log-head"><span>${logs.length} 条采样记录 · 最新在前</span><div class="right">
    ${ib('page:prev','back','上一页','',15,page===0?'disabled':'')}${page+1} / ${total}${ib('page:next','arrow','下一页','',15,page+1===total?'disabled':'')}</div></div>
    <div class="log-list">${logs.slice(page*size,(page+1)*size).map(([r,sp])=>{
      const pin={s:r.scope,t:r.t,k:logKey(r,sp),sample:r.sample,i:sp.i};
      const selected=fl.rid&&ui.focusSpan===sp.i;
      return `<div class="log ${selected?'highlight':''}" data-rid="${r.rid}" data-index="${sp.i}">
       <div class="log-body"><div class="log-meta"><code>${clockStr(sp.at,true)}</code>${pill(sp.level,sp.level.toLowerCase())}<b>${sp.svc}</b><span>${scopeName(c,r.scope)}</span>
         ${link('trace:'+r.rid,icon('traces',14)+r.rid+icon('right',12),'request-link','title="查看该请求的完整调用链"')}</div>
         <code class="message">${esc(sp.msg)}</code></div>
       ${pinBtn(pin,'日志 '+sp.name)}</div>`;
    }).join('')}</div>`;
}
function waterfall(list){
  const r=list.find(([r])=>r.rid===ui.rid)?.[0]||list[0][0];
  const spanChoices=list.map(([a])=>opt(a.rid,clockStr(a.begin)+' · '+a.rid+' · '+a.status+' · '+a.elapsed+' ms',r.rid)).join('');
  return `<div class="trace-head">
    ${select('tracePicker','选择链路',spanChoices)}
    ${link('log:'+r.rid,icon('logs',16)+'同请求日志','mini')}
    </div>
    <div class="trace-info">${pill(r.status,r.status==='200'?'ok':'bad')}<b>${c.route}</b><span>${scopeName(c,r.scope)} · ${r.version}</span><strong>${num(r.elapsed)} ms</strong></div>
    <div class="waterfall">${r.spans.map(sp=>{
      const k=traceKey(r,sp),p={k,s:r.scope,t:r.t,sample:r.sample,i:sp.i};
      const depth=sp.parent<0?0:sp.parent===0?1:r.spans[sp.parent].parent===0?2:3;
      return `<div class="span-row">
        ${link('log:'+r.rid+':'+sp.i,`<span class="span-name" style="padding-left:${depth*10}px"><small>${sp.svc} · +${sp.start} ms</small><b>${esc(sp.name)}</b></span>
        <span class="track"><i class="d${depth} ${sp.critical?'critical':''}" style="left:${sp.start/r.elapsed*100}%;width:${sp.dur/r.elapsed*100}%"></i></span>
        <span class="span-cost">${num(sp.dur)} ms</span>`,'span-select','title="查看本段日志"')}
        ${pinBtn(p,'链路 '+sp.name)}</div>`;
    }).join('')}</div>
    <div class="micro">条形为相对起点与耗时。父段包含子段，重叠的子段并行执行。点击任意一行回查同一请求。</div>`;
}
