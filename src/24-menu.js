function startGame(id,mode,seed,replace=false){
  if(!byId(id))return;
  pause();closeModal();
  let item=store.games.find(v=>v.id===id);
  if(!item||replace){
    item=game(id,mode||g.mode,seed||((1932+id*293)%10000));
    store.games=store.games.filter(v=>v.id!==id);
    store.games.push(item);
  }
  store.current=id;g=item;ui=freshUI();commandHistory=[];render(true);
  window.scrollTo(0,0);
  if(g.closed)showReview();
}
function confirmRestart(mode=g.mode,seed=g.seed){
  if(!g.closed&&(g.t||g.pins.length||g.guess.length||g.note||g.hints)){
    modal('restart','重新接班',`<p>将重新开始当前事件，未交班的现场笔记会被替换。已完成的记录会保留。</p>
      ${row('模式',modes[mode])}${row('种子',seed)}${dialogActions('确认重开','restartNow:'+mode+':'+seed)}`);
  }else startGame(c.id,mode,seed,true);
}
function gallery(){
  const stats=new Map();
  for(const record of store.records)if(!stats.has(record.id))stats.set(record.id,grade(record));
  const filter=ui.gallery,won=[...stats.values()].filter(s=>s.win).length;
  const entries=cases.filter(v=>filter==='all'||String(v.tier)===filter||filter==='weak'&&stats.get(v.id)&&(!stats.get(v.id).win||stats.get(v.id).score<85));
  modal('gallery','事件库',`<div class="gallery-summary">${icon('grid')}最近成绩中已通过 <b>${won} / ${cases.length}</b> 关 <span class="right">${link('mode',modes[g.mode]+icon('down',14),'mini')}</span></div>
    <div class="quick-metrics">${[['all','全部'],...levels.map((a,i)=>[String(i),a]),['weak','待重练']].map(([v,n])=>link('filter:'+v,n,'chip '+(v===filter?'chosen':''))).join('')}</div>
    <p>新事件沿用当前模式。已有进度的事件会从上次离开的时刻继续。</p>
    <div class="catalog">${entries.map(v=>{
      const s=stats.get(v.id),item=store.games.find(gg=>gg.id===v.id);
      const current=item&&!item.closed;
      return link('open:'+v.id,`<span class="case-num">${pad(v.id)}</span><span><b>${v.title}</b><small>${levels[v.tier]} · ${v.page} · ${mmss(v.limit*TICK)}</small></span>
        ${current?pill(v.id===c.id?'当前':'继续','blue'):s?pill(s.score+' 分',s.win?'ok':'bad'):icon('right',15)}`,'case-card '+(v.id===c.id?'current':''));
    }).join('')||empty('暂无待重练事件','未通过或低于 85 分时会自动归入这里。')}</div>`,'wide');
}
function records(){
  const results=store.records.map(r=>({g:r,c:byId(r.id),r:grade(r)}));
  const themes={};
  const latest=new Set();
  for(const item of results){
    if(latest.has(item.c.id))continue;
    latest.add(item.c.id);
    if(item.r.score>=85&&item.r.win)continue;
    (themes[item.c.topic]??=[]).push(item);
  }
  modal('records','训练记录',`<div class="gallery-summary">本机最近 ${results.length} 局 <span>·</span> ${results.filter(a=>a.r.win).length} 次通过
      <span class="right">${link('csv',icon('download',16)+'成绩 CSV','mini')}${link('export','完整备份','mini')}</span></div>
    <h3>按薄弱主题重练</h3>
    <p>按每关最近成绩归类。未通过或低于 85 分会留在这里。</p>
    <div class="dialog-list">${Object.entries(themes).map(([name,items])=>link('drill:'+items[0].c.id,`<span><b>${name} · ${items.length} 关</b><small>从 ${items[0].c.title} 开始</small></span>${icon('right')}`,'list-btn')).join('')||'<div class="micro">暂无薄弱主题。</div>'}</div>
    <h3>交班记录</h3><div class="dialog-list">${results.map(({g:item,c:v,r},i)=>link('archive:'+i,`<span><b>${codeOf(v.id)} · ${v.title}</b><small>${modes[item.mode]} · ${mmss(item.t*TICK)} · 种子 ${item.seed}</small></span>${pill((r.win?'通过 · ':'重练 · ')+r.score,r.win?'ok':'bad')}`,'list-btn')).join('')||empty('本机还没有交班记录','完成一次演练后在这里重访复盘。')}</div>`,'medium');
}
function archive(i){
  const old=g;
  g=store.records[i];refreshData();
  const detail=reviewBody().replace(/<div class="review-buttons">.*?<\/div>/,'');
  g=old;refreshData();
  modal('archive','历史复盘',link('records',icon('back',16)+'训练记录','mini')+detail,'wide');
}
function storage(){
  modal('storage','本地存档与备份',`<p>${saved?'当前浏览器已保存本局。':'当前浏览器无法持久保存。本次练习仍可继续，请导出备份。'}本文件不联网。保存每关最新进度与最多 80 次交班记录，包含个人填写的复盘。</p>
    <div class="dialog-list">
    ${link('export',icon('download')+'导出进度与记录 · JSON','list-btn')}
    ${link('csv',icon('stats')+'导出成绩表 · CSV（不含小结）','list-btn')}
    ${link('import',icon('upload')+'从本地文件恢复','list-btn')}</div>
    <p>移动 HTML、换浏览器或使用隐私窗口前建议先导出。导入会校验结构和操作顺序，确认后才替换当前进度。</p>`);
}
function downloadProgress(csv=false){
  let content=JSON.stringify(store,null,2);
  if(csv){
    const rows=[['事件','标题','主题','难度','模式','种子','结局','总分','模拟秒数','消耗操作点','接班后受影响次数','判断命中数','关键面板数','有效反证','提示数','待重练']];
    for(const v of store.records){
      const sim=simulate(v),c=sim.c,r=grade(v,sim);
      rows.push([codeOf(v.id),c.title,c.topic,levels[c.tier],modes[v.mode],v.seed,
        r.win?'通过':v.closed==='timeout'?'超时':v.closed==='giveup'?'提前交班':'未通过',r.score,v.t*TICK,costOf(v),
        sim.last.incident,r.correct,r.strong,r.against?'是':'否',v.hints,r.win&&r.score>=85?'否':'是']);
    }
    // 仅写固定字段和可复算数值。自由文本仅进入可导回的 JSON。
    content='\ufeff'+rows.map(r=>r.map(value=>'"'+String(value).replaceAll('"','""')+'"').join(',')).join('\r\n');
  }
  const a=document.createElement('a'),url=URL.createObjectURL(new Blob([content],{type:csv?'text/csv;charset=utf-8':'application/json'}));
  a.download=csv?'值班现场-成绩.csv':'值班现场-本地记录.json';a.href=url;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
let imported=null;
el('importer').addEventListener('change',async e=>{
  const file=e.target.files[0];e.target.value='';
  if(!file)return;
  try{
    if(file.size>2e6)throw Error('过大');
    imported=decode(await file.text());
    modal('import','确认导入',`<p>该备份含 ${imported.games.length} 关进度与 ${imported.records.length} 次交班，导入会替换本机现有记录。</p>${dialogActions('导入并替换','importNow','取消','storage')}`);
  }catch(e){imported=null;toast('文件无效、内容过大或版本不符。现有记录没有改变。')}
});
function help(){
  modal('help','两分钟上手',`<p>你在虚构的潮汐票务值班。时钟默认暂停，阅览和写笔记不耗时。所有操作只影响本地模型。</p>
    <ol class="howto">
     <li><b>看偏差</b> · 对照基线和近期变更。点击曲线回到历史样本，切换路由组检查分布。</li>
     <li><b>串证据</b> · 点图钉标记故障中的记录。需要 3 个不同面板各有一条有效线索，另有 1 条反证，最多 6 条。重复标记同一项会替换或移除。</li>
     <li><b>选假设</b> · 先查一条异常请求，点请求 ID 展开链路。重叠段不能相加。点击调用段可回查日志。</li>
     <li><b>干预</b> · 在处置台核对影响再执行。时间和操作点有限，撤回只恢复配置。停止入口仍计入用户损失。</li>
     <li><b>确认恢复</b> · 持久修复后撤回临时措施，快进观察。进入验证面板，确认恢复并写下交班小结。正式提交会结束本局。</li>
    </ol>
    <h3>键盘与时间</h3>
    ${row('打开查询','⌘ / Ctrl + K')+row('运行或暂停','空格')+row('推进 15 秒','→')+row('切换观测面板','1 到 8')+row('图表检查与回看','← / → · 回车')+row('关闭面板','Esc')}
    <p>自动运行每 ${6/ui.speed} 秒推进一个采样点，打开弹窗或离开页面自动暂停。更多菜单可调速、备份和重开。</p>
    <div class="inline-actions">${link('sampling','采样说明','secondary')}${link('close','开始排查','primary')}</div>`,'medium');
}
function sampling(){
  modal('sampling','采样与统计口径',`<p>每个点代表截至标记时刻的 15 秒。基线取变更前同一路由组的完整正常窗口平均值，趋势图单位见图例。当前值取所选窗口的最后一个点。</p>
    <p>业务失败率按受理量计算，完全关闭入口时显示 100% 不可用。成功吞吐扣除拒绝与失败。受影响次数按每窗入口与成功吞吐之差累计，包括降级拒绝。计分只使用接班后的增量。</p>
    <p>延迟为教学分位数，无受理请求时留空。每个路由组每窗最多展示两条合成请求，优先抽取异常并保留正常对照。不要用日志占比估算全局错误率。</p>
    <p>路由组 A / B / C 对应服务实例分组，扩容不改变分组名称。资源面板展示代表进程和共享组件的采样，缓存、数据库和队列按服务汇总。异步关卡按业务完成口径衡量，等待回执可能超时。</p>
    <p>复盘按证据来源、判断、损失、风险、修复和持续稳定计分。未通过最高 69 分，提示每层扣 3 分。数据为虚构演练，详见离线包中的原理说明。</p>`);
}
function more(){
  modal('more','本局设置',`<div class="row"><span>运行速度</span>${select('speed','运行速度',[[1,'1× · 6 秒一步'],[2,'2× · 3 秒一步'],[4,'4× · 1.5 秒一步']].map(([n,t])=>opt(n,t,ui.speed)).join(''))}</div>
    <div class="dialog-list">
     ${link('mode',icon('target')+'切换模式 · '+modes[g.mode],'list-btn')}
     ${link('events',icon('rewind')+'查看处置时间线','list-btn')}
     ${link('storage',icon('cloud')+'本地存档与备份','list-btn')}
     ${link('restart',icon('rewind')+'同种子重开 · '+g.seed,'list-btn')}
     ${link('variant',icon('pulse')+'更换种子重开','list-btn')}
     ${link('quit',icon('flag')+'提前交班并复盘','list-btn')}</div>`);
}
function query(){
  historyIndex=commandHistory.length;
  modal('query','本地查询',`<p>仅支持下列只读教学指令。直接点击中文按钮也能打开面板。</p>
    <div class="cmd-input">${icon('prompt',21)}<input id="command" maxlength="70" placeholder="输入 threads 或 logs warn" aria-label="教学指令" autocomplete="off" autofocus>${link('submitCommand','查询','primary')}</div>
    <div id="commandError" role="status" class="micro">Tab 补全 · ↑ ↓ 历史 · 回车执行</div>
    <div id="suggestions" class="commands"></div>`,'medium');
  suggest();
}
function suggest(){
  const input=el('command').value.trim().toLowerCase();
  const keys=Object.keys(queries).filter(k=>k.startsWith(input.split(' ')[0]));
  el('suggestions').innerHTML=keys.map(k=>link('command:'+k,`<code>${k} ${queries[k][2]||''}</code><span>${queries[k][0]}</span>`,'list-btn')).join('')||'<p>未匹配。可用 help 列出全部指令。</p>';
}
function runQuery(value){
  const parsed=parseQuery(value,requests);
  if(!parsed){el('commandError').textContent='无效指令或当前窗口找不到请求。仅接受列表内的指令和参数。';return}
  const {cmd,arg,panel}=parsed;
  if(cmd==='help'){el('command').value='';suggest();el('commandError').textContent='logs 支持 error、warn、info 或当前窗口的请求 ID，trace 支持请求 ID。';return}
  if(cmd==='history'){
    el('suggestions').innerHTML=commandHistory.slice().reverse().map((item,i)=>link('history:'+i,esc(item),'list-btn')).join('')||'<p>本局还没有查询记录。</p>';return;
  }
  commandHistory.push(value.trim());commandHistory=commandHistory.slice(-24);
  closeModal();ui.filters=blankFilters();
  if(arg&&cmd==='trace')ui.rid=arg;
  if(arg&&cmd==='logs'){if(arg.startsWith('r'))ui.filters.rid=arg;else ui.filters.level=arg.toUpperCase()}
  setPanel(panel);
  if(cmd==='pool')root.querySelector('[data-fact="connection"]')?.scrollIntoView({block:'center'});
}
