function modal(key,title,body,size=''){
  const old=overlay.open,focused=document.activeElement;
  const act=old?focused?.dataset.act:null;
  if(!old)previousFocus=focused;
  if(timer){pause();render()}
  ui.modal=key;
  document.body.appendChild(el('toast'));
  overlay.className=size;
  overlay.innerHTML=`<div class="modal-head"><h2 id="modal-title">${title}</h2>
    ${ib('close','close','关闭','',20)}</div><div class="modal-body">${body}</div>`;
  if(!old)overlay.showModal();
  const next=(act&&overlay.querySelector('[data-act="'+CSS.escape(act)+'"]'))||overlay.querySelector('[autofocus]')||overlay.querySelector('button');
  next?.focus({preventScroll:true});
  overlay.scrollTop=0;
}
function closeModal(){
  if(!overlay.open)return;
  document.body.appendChild(el('toast'));
  ui.modal='';overlay.close();overlay.innerHTML='';
  if(previousFocus?.isConnected)previousFocus.focus({preventScroll:true});
  else if(previousFocus?.dataset.act)root.querySelector('[data-act="'+CSS.escape(previousFocus.dataset.act)+'"]')?.focus({preventScroll:true});
  previousFocus=null;
}
function dialogActions(mainLabel,act,cancelLabel='返回',cancel='close',cls=''){
  return `<div class="dialog-actions">${link(cancel,cancelLabel,'secondary')}${link(act,mainLabel,'primary '+cls)}</div>`;
}
function showModes(){
  modal('mode','选择训练模式',`<p>当前练习为 <b>${modes[g.mode]}</b>。新模式会从告警重新开始，保留已交班记录。</p>
    <div class="dialog-list">${Object.entries(modes).map(([key,label],i)=>link('switchMode:'+key,`<span><b>${label}</b><small>${['随调查进度给出步骤，按需使用三级提示。','自己规划排查顺序，可按需开启提示。','不提供提示，交班后才显示解答。'][i]}</small></span>`+(key===g.mode?icon('check'):icon('right')),'list-btn')).join('')}</div>`);
}
function showGuess(){
  const suspects=shuffled(c.suspects.map((_,i)=>i),g.seed,87);
  modal('guess','选择待验证假设',`<p>需要 ${c.answers.length} 项。可以随证据调整，提交后才判定。${c.id===20?'请为两个原因分别保留来自对应组件的直接证据。':''}</p>
    <div class="dialog-list">${suspects.map((i,j)=>link('choose:'+i,`<span class="letter">${letters[j]}</span><span>${esc(c.suspects[i])}</span>${g.guess.includes(i)?icon('check'):''}`,'list-btn guess-btn '+(g.guess.includes(i)?'chosen':''),'aria-pressed="'+g.guess.includes(i)+'"')).join('')}</div>
    <div class="dialog-actions">${link('close','回到现场','primary')}</div>`);
}
function showPins(){
  modal('pins','调查笔记 · '+g.pins.length+'/6',`<p>选择证据可回看标记时的现场。故障中的关键证据需覆盖 3 个不同面板，另记 1 条反证。同一项再次标记会替换记录。</p>
    <div class="dialog-list">${g.pins.map((p,i)=>{
      const d=pinData(g,sim,p);
      return `<div class="pin-detail">${link('inspect:'+i,`<small>${panels[d.panel]} · ${stamp(c,p.t)} · ${scopeName(c,p.s)}</small><b>${esc(d.title)} · ${esc(d.value)}</b><small>${esc(d.detail)}</small>`,'list-btn')}${ib('unpin:'+i,'close','删除证据')}</div>`;
    }).join('')||empty('还没有标记证据')}</div>`);
}
function showHints(){
  if(g.mode==='exam')return;
  modal('hint','分层提示',`<p>每打开一层扣 3 分。再次阅读已经打开的提示不扣分。</p>
    ${c.hints.slice(0,g.hints).map((text,i)=>`<div class="hint-box"><b>${['观察方向','交叉验证','处置思路'][i]}</b><p>${esc(text)}</p></div>`).join('')}
    ${g.hints<3?dialogActions('解锁第 '+(g.hints+1)+' 层 · −3 分','getHint'):link('close','回到现场','secondary full')}`);
}
function showActions(){
  if(ui.spot!=null)return modal('actions','正在回看历史',`<p>历史样本只能查阅和标记。回到 ${stamp(c,g.t)} 后再执行处置。</p>${dialogActions('返回当前','live')}`);
  const a=sim.last.active;
  const ordered=shuffled(c.actions.filter(o=>o.key!=='stop'),g.seed,127).concat(c.actions.find(o=>o.key==='stop'));
  ordered.sort((u,v)=>Number(!!a[v.key])-Number(!!a[u.key]));
  modal('actions','处置台',`<div class="action-summary">${icon('clock')}剩余 ${mmss((c.limit-g.t)*TICK)}<i></i>${icon('battery')}可用 ${c.budget-costOf(g)} 点</div>
    <p>选择操作查看预计副作用。确认后直接推进到生效时刻，撤回耗时 15 秒，不退还已用点数。</p>
    ${c.id===20?'<p class="notice amber">本次变更受保护，必须先进入隔离模式并保持到两项改动完成。被拦截也会消耗资源。</p>':''}
    <div class="action-list">${ordered.map(o=>{
      const on=!!a[o.key];
      return link('action:'+o.key,`<span><b>${on?pill('生效中','ok')+' ':''}${o.name}</b>
        <small>${on?'查看撤回影响':o.desc}</small></span><span class="action-meta">${on?'撤回 · 15s':o.steps*TICK+'s · '+o.cost+' 点'}${icon('right',16)}</span>`,'list-btn '+(on?'chosen':''));
    }).join('')}</div>`,'medium');
}
function actionDetail(key){
  const o=c.actions.find(a=>a.key===key),undo=!!sim.last.active[key];
  if(!o)return;
  const text=undo?'撤回「'+o.name+'」':o.name;
  const cost=undo?0:o.cost, time=(undo?1:o.steps)*TICK;
  modal('detail',text,`<p>${undo?'恢复此项变更前的配置，其他已执行措施继续生效。':o.desc}</p>
    ${row('模拟时间',stamp(c,g.t)+' → '+clockStr(timeOf(c,g.t)+time*1000))}
    ${row('消耗',time+' 秒 · '+cost+' 点')}
    ${row('操作后余额',Math.max(0,c.budget-costOf(g)-cost)+' 点')}
    <div class="notice amber">${icon('alert')}<div><b>预计副作用</b><p>${undo?(['hold','side','scale','trap','stop'].includes(key)?'入口与负载可能重新变化，请复查业务指标。':'持久修复被移除，原先的问题可能再次出现。'):o.effect}</p></div></div>
    ${g.t+time/TICK>=c.limit?'<p class="danger-text">此操作将触及交班时限。</p>':''}
    ${dialogActions((undo?'确认撤回':'执行处置')+' · +'+time+'s','run:'+key+':'+Number(undo),'返回处置台','actions',!undo&&o.risk===3?'danger':'')}`);
}
function showRestore(){
  const now=sim.last, v=now.m.views.all;
  if(ui.spot!=null)return modal('restore','正在回看历史','<p>回到当前时刻再核对恢复状态。</p>'+dialogActions('回到当前','live'));
  const need=requirements(g,sim);
  const status=(ok,text,extra)=>`<div class="condition ${ok?'met':''}">${icon(ok?'check':'clock',16)}<span>${text}</span><b>${extra}</b></div>`;
  modal('restore','验证恢复与复盘',`<p>核对全部实例的当前状态。变更完成之后，每个完整的 15 秒采样点都计入连续观察。</p>
    <div class="checklist">
      ${status(v.err<1,'失败率 < 1%',v.err+'%')}
      ${status(v.p95!=null&&v.p95<=c.p95*1.3,'P95 ≤ '+round(c.p95*1.3)+' ms',v.p95==null?'空窗':v.p95+' ms')}
      ${status(v.accepted>=c.base*.92,'受理量 ≥ 基线的 92%',num(v.accepted)+' 次/s')}
      ${[10,11,12,20].includes(c.id)?status(now.m.healthyExtra,'Ready < 100 · 在途 ≤ 80 · 无重复效果',now.m.ready+' / '+now.m.unacked+' / '+now.m.duplicate):''}
      ${status(now.restored&&now.clean,'持久处置生效，临时措施已撤回',now.restored&&now.clean?'已满足':'待处理')}
      ${status(now.streak>=c.observe,'连续稳定',Math.min(now.streak,c.observe)*TICK+' / '+c.observe*TICK+' s')}
    </div>
    <div class="inline-actions">
      ${link('watch','观察 15s','secondary')}${link('confirm',icon('verified')+(g.confirmed!==null?'已确认恢复':'确认恢复'),'primary',g.confirmed!==null?'disabled':'')}
    </div>
    <label for="note" class="note-title">当班小结 <span>至少 8 字 · 仅本地保存</span></label>
    <textarea id="note" maxlength="500" rows="3" placeholder="记录影响范围、判断依据和恢复验证方法…">${esc(g.note)}</textarea>
    <div class="micro" id="remaining">${esc(need.length?'尚需完成 · '+need.join('，'):'可以提交。交班时将判定假设、证据链与反证。')}</div>
    ${dialogActions('提交复盘并评分','finish','继续排查')}`,'medium');
}
function eventList(){
  return `<ol class="timeline">
    <li><time>${stamp(c,ONSET-1)}</time><div>${c.change}</div></li>
    <li><time>${stamp(c,0)}</time><div>收到告警 · ${c.page}失败率 ${sim.at(0).m.views.all.err}%</div></li>
    ${g.ops.map(o=>`<li><time>${stamp(c,o.end)}</time><div><b>${opText(c,o)}</b><small>耗时 ${(o.end-o.start)*TICK} s · 失败率 ${sim.at(o.end).m.views.all.err}% · 接班后损失 ${num(sim.at(o.end).incident)} 次</small></div></li>`).join('')}
    ${g.confirmed===null?'':'<li><time>'+stamp(c,g.confirmed)+'</time><div>已验证连续恢复</div></li>'}
    <li><time>${stamp(c,g.t)}</time><div>${g.closed?'交班':'当前'} · 累计影响 ${num(sim.last.impact)} 次</div></li>
  </ol>`;
}
function timePicker(){
  const opts=sim.frames.slice().reverse().map(fr=>opt(fr.t,stamp(c,fr.t)+' · '+fr.m.views.all.err+'% 失败率',f.t)).join('');
  modal('time','回看现场',`<p>选定历史采样，趋势、日志、调用链和资源面板会一起回到这个时刻。仍可标记历史证据。</p>
    <div class="inline-actions">${link('jump:'+(ONSET-2),'故障前','secondary')}${link('jump:0','告警时','secondary')}${link('live','当前','secondary')}</div>
    <div class="inline-actions">${select('jumpTime','历史采样点',opts)}${link('jumpPick','前往','primary')}</div>
    ${eventList()}`);
}
function reviewBody(){
  const r=grade(g,sim),missing=requirements(g,sim);
  const unmarked=[...c.proof,...c.against].filter(k=>!g.pins.some((p,i)=>p.k===k&&r.roles[i]!=='weak'));
  const weak=missing.concat(r.correct<c.answers.length?['重新判断独立原因']:[],r.strong<3?['补齐来自不同面板的有效证据']:[],!r.against?['补充可排除其他假设的反证']:[],!r.dualEvidence?['复合事故需要分别保留缓存和队列的直接记录']:[]);
  return `<div class="verdict ${r.win?'win':''}"><div><small>${codeOf(c.id)} / ${c.title}</small>
    <h3>${r.win?'交班成功':g.closed==='timeout'?'时间用尽':g.closed==='giveup'?'提前交班':'证据或判断不足'}</h3>
    <p>用时 ${mmss(g.t*TICK)} · 受影响 ${num(sim.last.incident)} 次 · 使用 ${costOf(g)} 点</p></div>
    <div class="score">${r.score}<small>/100</small></div></div>
    ${weak.length?'<div class="notice amber">'+weak.join('，')+'。</div>':''}
    <div class="review-buttons">${link('restart','重练本关','secondary')}${link('gallery','事件库','secondary')}${link('next','下一关'+icon('arrow'),'primary')}</div>
    <h3>事故还原</h3><p>${c.why}</p>
    <h3>本轮判断</h3><p>${g.guess.map(i=>(c.answers.includes(i)?'✓ ':'× ')+c.suspects[i]).join('、')||'未选择假设'}</p>
    <p>关键原因 · ${c.answers.map(i=>c.suspects[i]).join('、')}</p>
    <h3>现场证据</h3><div class="review-evidence">
    ${g.pins.map((p,i)=>{
      const d=pinData(g,sim,p);
      return `<div>${pill(({proof:'关键',against:'反证',weak:'不足'})[r.roles[i]],r.roles[i]==='weak'?'':'ok')}<span>${stamp(c,p.t)} · ${panels[d.panel]} · ${esc(d.title)}<small>${esc(d.value)} · ${esc(d.detail)}</small></span></div>`;
    }).join('')||'<p>本轮未标记证据。</p>'}</div>
    ${unmarked.length?`<details class="missed"><summary>未标记的线索 · ${unmarked.length} 条</summary><p>以下取自告警窗口 ${stamp(c,0)}，可在工作台回看核对。</p>
    <div class="review-evidence">${unmarked.map(k=>{
      const info=reviewSample(g,sim,k);
      if(!info)return '';
      return `<div>${pill(c.against.includes(k)?'反证':'关键','blue')}<span>${panels[info.panel]} · ${labels[k]}<small>${esc(info.value)}<br>${esc(info.detail)}</small></span></div>`;
    }).join('')}</div></details>`:'<p>本轮已覆盖全部建议线索。</p>'}
    <h3>得分明细</h3><div class="score-table">${r.parts.map(([name,n,cap,detail])=>`<div><b>${name}</b><small>${detail}</small><b>${n} / ${cap}</b></div>`).join('')}</div>
    <p>提示扣 ${g.hints*3} 分，合计 ${r.raw} 分。${r.win?'':'未通关最高 69 分。'}每项最低 0 分。暂停入口扣 7，次要变更扣 2，错误或拦截扣 4，有效回退每次减免 1。</p>
    <h3>处置时间线</h3>${eventList()}
    <h3>副作用与误区</h3><p>${c.pitfall}</p>
    ${g.ops.filter(o=>!o.undo).map(o=>`<p>· ${opText(c,o)} · ${o.blocked?'变更未生效，损失操作点和时间。':c.actions.find(a=>a.key===o.key).effect}</p>`).join('')}
    <h3>建议短路径</h3><p>${solution(c)} → 指标达标后稳定 ${c.observe*TICK} 秒 → 确认。${c.id!==20?'如需先止损，可使用「'+c.actions.find(a=>a.key==='hold').name+'」，修复后撤回。':''}</p>
    <h3>长期改进</h3><p>${c.lesson}</p>
    <h3>我的交班记录</h3><p class="user-note">${esc(g.note||'未填写')}</p>
    <div class="micro">原理索引 · ${c.refs.join(' / ')}（见随附原理与简化说明）。所有参数均为教学合成数据。</div>`;
}
function showReview(){
  if(!g.closed)return;
  modal('review','值班复盘',reviewBody(),'wide');
}
function recordResult(){
  pause();store.records.unshift(JSON.parse(JSON.stringify(g)));store.records.length=Math.min(80,store.records.length);
  render(true);showReview();
}
function compare(){
  const available=[ONSET-2,0,...g.ops.map(o=>o.end),g.t].filter((t,i,a)=>a.indexOf(t)===i);
  const times=available.length>4?[available[0],0,...available.slice(-2)]:available;
  const keys=[...new Set([ui.metric,'err','good','p95','p99','q','cpu','threadsQ','dbCPU','hit','ready','unacked','ackRate'])];
  const heads=times.map(t=>t===ONSET-2?'故障前':t===0?'告警时':t===g.t?'当前':'上次变更');
  modal('compare','同组对照 · '+scopeName(c,ui.scope),`<p>每列是一个完整采样点。点击时间回到对应现场，完整操作可在时间线查看。</p>
    <div class="compare-scroll"><table class="compare"><thead><tr><th>指标</th>${times.map((t,i)=>`<th>${heads[i]}<br>${link('jump:'+t,stamp(c,t),'mini mono')}</th>`).join('')}</tr></thead>
    <tbody>${keys.map(k=>`<tr><th>${seriesInfo[k][0]} <small>${seriesInfo[k][1]}</small></th>
      ${times.map(t=>`<td>${metricText(point(sim.at(t),ui.scope,k),k)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <div class="micro">“—” 表示没有受理或采样，不能作为零延迟。共享资源按全服务口径。</div>
    ${dialogActions('返回现场','close','时间线','events')}`,'medium');
}
