function resetSearch(){
  ui.filters=blankFilters();ui.rid=null;ui.focusSpan=null;
}
function retarget(){
  // 改时间窗或实例时保留主动输入的条件，只取消来自跳转的单请求限定。
  ui.filters.page=0;ui.filters.rid='';ui.rid=null;ui.focusSpan=null;
}
function seePanel(){
  const rect=el('observations').getBoundingClientRect();
  if(rect.top>window.innerHeight-260||rect.top<0)el('observations').scrollIntoView({block:'start'});
  root.querySelector('.tabs .active')?.scrollIntoView({block:'nearest',inline:'nearest'});
}
function setPanel(panel){
  closeModal();ui.panel=panel;ui.expanded=panel==='overview';render();seePanel();
}
function ifClosed(){
  if(g.closed){showReview();return true}return false;
}
function tickGame(steps,watch=false){
  if(ifClosed())return;
  if(ui.spot!=null){pause();toast('正在回看，返回当前后才能推进时间。');return}
  if(!advance(g,steps))return;
  if(g.closed)return recordResult();
  render(true);
  if(watch)showRestore();
  if(timer&&sim.last.streak===c.observe){pause();render();toast('已完成观察窗口，请手动确认恢复。')}
}
function changeTime(t=null){
  pause();closeModal();ui.spot=t===g.t?null:t;resetSearch();render();
  if(ui.spot!=null)toast('正在回看 '+stamp(c,f.t)+' 的现场，可标记历史证据。');
}
function inspect(i){
  const pin=g.pins[i];if(!pin)return;
  ui.scope=pin.s;changeTime(pin.t);
  if(pin.i!==undefined){
    const r=traceAt(g,f,pin.s,pin.sample);
    ui.rid=r.rid;ui.filters.rid=r.rid;ui.focusSpan=pin.i;
  }
  setPanel(panelOf(pin.k));
  const node=root.querySelector('[data-fact="'+pin.k+'"]')||root.querySelector('.highlight')||root.querySelector('#data-pane .pinned');
  if(node){node.scrollIntoView({block:'center'});node.classList.add('inspect');setTimeout(()=>node.classList.remove('inspect'),2000)}
}
function handleAction(id){
  const [act,a,b,d,e,h]=id.split(':');
  const n=Number(a);
  if(g.closed&&!['compare','time','jump','jumpPick','live','expand','tab','metric','scope','page','resetFilters','trace','peer','log','inspect','pins','events','notebook','daily','query','command','history','submitCommand','close','home','next','open','drill','archive','gallery','records','filter','restart','variant','restartNow','mode','switchMode','csv','export','import','importNow','storage','help','sampling','more','review'].includes(act)){showReview();return}
  switch(act){
    case 'home':closeModal();ui.panel='overview';ui.expanded=true;resetSearch();render();window.scrollTo(0,0);break;
    case 'close':closeModal();break;
    case 'help':help();break;
    case 'gallery':gallery();break;
    case 'filter':ui.gallery=a;gallery();break;
    case 'records':records();break;
    case 'archive':archive(n);break;
    case 'storage':storage();break;
    case 'export':downloadProgress();break;
    case 'csv':downloadProgress(true);break;
    case 'import':el('importer').click();break;
    case 'importNow':if(imported){store=imported;imported=null;startGame(store.current)}break;
    case 'query':query();break;
    case 'command':runQuery(a);break;
    case 'history':runQuery(commandHistory.slice().reverse()[n]);break;
    case 'submitCommand':runQuery(el('command').value);break;
    case 'mode':showModes();break;
    case 'switchMode':if(modes[a]&&a!==g.mode)confirmRestart(a);else {closeModal();ifClosed()}break;
    case 'open':startGame(n);break;
    case 'drill':{
      const item=store.games.find(item=>item.id===n);
      startGame(n,g.mode,item?.seed,!!item?.closed);break;
    }
    case 'next':startGame(g.id%cases.length+1);break;
    case 'restart':confirmRestart();break;
    case 'variant':confirmRestart(g.mode,g.seed*37%999983+1);break;
    case 'restartNow':startGame(c.id,a,Number(b),true);break;
    case 'more':more();break;
    case 'sampling':sampling();break;
    case 'time':timePicker();break;
    case 'compare':compare();break;
    case 'jumpPick':changeTime(Number(el('jumpTime').value));break;
    case 'jump':changeTime(n);break;
    case 'live':changeTime();break;
    case 'advance':pause();tickGame(n);break;
    case 'play':
      if(ui.spot!=null){toast('请先返回当前时间。');break}
      if(timer)pause();else timer=setInterval(()=>tickGame(1),6000/ui.speed);
      render();break;
    case 'metric':ui.metric=a;ui.expanded=true;render();if(el('chart').getBoundingClientRect().top<0)el('chart').scrollIntoView({block:'center'});break;
    case 'expand':ui.expanded=!ui.expanded;render();break;
    case 'tab':
      if(a!==ui.panel)resetSearch();
      setPanel(a);break;
    case 'scope':ui.scope=a;retarget();render();break;
    case 'daily':{
      const daily=round(c.base*86400*.54);
      modal('daily','前一日业务简报',`<p>潮汐票务 · ${c.page} · 合成训练日报</p>
      ${row('完成及失败总量',num(daily)+' 次')+row('失败样本总数',num(round(daily*.0018))+' 次')+row('同档入口',num(c.base)+' 次/s')+row('P95 延迟',c.p95+' ms')+row('可用路由组','3 / 3')}
      <p>昨日同档没有持续告警。例行海报压缩曾记录格式警告，主交易链路未见同步异常。今日观测以本局变更前样本为准。</p>`);break;
    }
    case 'page':ui.filters.page+=a==='next'?1:-1;el('results').innerHTML=resultPane();seePanel();break;
    case 'resetFilters':resetSearch();render();break;
    case 'trace':resetSearch();ui.rid=a;setPanel('traces');break;
    case 'peer':resetSearch();ui.filters.service=a;setPanel('traces');break;
    case 'log':resetSearch();ui.filters.rid=a;ui.focusSpan=b===undefined?null:Number(b);setPanel('logs');
      root.querySelector('.log.highlight')?.scrollIntoView({block:'center'});break;
    case 'notebook':modal('notebook','当班调查',notebook(true));break;
    case 'guess':showGuess();break;
    case 'choose':choose(g,n);render(true);showGuess();break;
    case 'pin':{
      const pin={k:a,t:Number(b),s:d};
      if(e!==''){pin.sample=Number(e);pin.i=Number(h)}
      const msg=mark(g,sim,pin);
      render(true);toast(msg||((g.pins.some(p=>p.k===a)?'已记入调查笔记 · ':'已移除 · ')+labels[a]));break;
    }
    case 'inspect':inspect(n);break;
    case 'unpin':g.pins.splice(n,1);render(true);
      if(ui.modal==='pins')showPins();else if(ui.modal==='notebook')handleAction('notebook');break;
    case 'pins':showPins();break;
    case 'hint':showHints();break;
    case 'getHint':hint(g);render(true);showHints();break;
    case 'actions':showActions();break;
    case 'action':actionDetail(a);break;
    case 'run':{
      const undo=b==='1',msg=execute(g,a,undo);
      if(msg){toast(msg);break}
      closeModal();resetSearch();ui.expanded=true;
      if(g.closed){recordResult();break}
      render(true);
      const last=g.ops[g.ops.length-1];
      toast(opText(c,last)+' · +'+(last.end-last.start)*TICK+'s');
      window.scrollTo(0,0);break;
    }
    case 'events':modal('events','现场时间线',eventList()+link('time','回看采样','secondary full'));break;
    case 'restore':showRestore();break;
    case 'watch':tickGame(1,true);break;
    case 'confirm':{
      const msg=verifyRecovery(g,sim);
      if(msg)toast(msg);else{render(true);showRestore();toast('已确认恢复，提交前请核对证据链。')}break;
    }
    case 'finish':{
      const msg=finish(g);
      if(msg){el('remaining').textContent='尚需完成 · '+msg;el('remaining').classList.add('danger-text');return}
      recordResult();break;
    }
    case 'review':showReview();break;
    case 'quit':modal('quit','提前交班',`<p>本次记录会标记为未通过并展示完整解答。仍可回到现场继续排查。</p>
      <p>${esc(requirements(g,sim).join('，')||'已具备提交条件，建议正常提交。')}</p>
      ${dialogActions('结束本轮并看解答','giveup','继续排查','close','danger')}`);break;
    case 'giveup':finish(g,true);recordResult();break;
  }
}
document.addEventListener('click',ev=>{
  const btn=ev.target.closest('button[data-act]');
  if(btn&&!btn.disabled){handleAction(btn.dataset.act);return}
  const chart=ev.target.closest('#chart');
  if(chart){
    const r=chart.getBoundingClientRect();
    const index=Math.round(clamp((ev.clientX-r.left)/r.width)*Number(chart.getAttribute('aria-valuemax')));
    changeTime(windowStart()+index);
  }
});
document.addEventListener('pointermove',ev=>{
  const chart=ev.target.closest('#chart');
  if(chart){
    const r=chart.getBoundingClientRect();
    pointHover(Math.round((ev.clientX-r.left)/r.width*Number(chart.getAttribute('aria-valuemax'))));
  }else if(el('cross')&&!el('cross').hidden&&document.activeElement!==el('chart'))el('cross').hidden=true;
});
document.addEventListener('change',ev=>{
  const {id,value}=ev.target;
  switch(id){
    case 'scope':ui.scope=value;retarget();render();break;
    case 'span':ui.span=Number(value);retarget();render();break;
    case 'series':ui.metric=value;render();break;
    case 'level':case 'service':case 'period':ui.filters[id]=value;ui.filters.page=0;el('results').innerHTML=resultPane();break;
    case 'tracePicker':ui.rid=value;el('results').innerHTML=resultPane();el('tracePicker')?.focus({preventScroll:true});break;
    case 'speed':ui.speed=Number(value);break;
  }
});
document.addEventListener('focusin',ev=>{
  if(timer&&ev.target.matches('input,select,textarea')){
    pause();const button=root.querySelector('[data-act="play"]');
    if(button){button.innerHTML=icon('play',15)+'运行';button.className=''}
    const time=root.querySelector('.time-select');
    if(time)time.innerHTML=time.innerHTML.replace('运行','暂停');
  }
});
document.addEventListener('input',ev=>{
  const {id,value}=ev.target;
  if(id==='word'){
    ui.filters.q=value;ui.filters.page=0;el('results').innerHTML=resultPane();
  }else if(id==='command')suggest();
  else if(id==='note'&&!g.closed){
    g.note=value;persist();
    const need=requirements(g,sim);
    el('remaining').textContent=need.length?'尚需完成 · '+need.join('，'):'提交后将判定假设、证据链与反证。';
  }
});
document.addEventListener('keydown',ev=>{
  if(ev.isComposing||ev.keyCode===229)return;
  const id=ev.target.id, key=ev.key;
  if(id==='command'){
    const input=ev.target;
    if(key==='Enter'){ev.preventDefault();runQuery(input.value);return}
    if(key==='Tab'&&!ev.shiftKey&&input.value.trim()){
      const option=Object.keys(queries).find(k=>k.startsWith(input.value.trim().toLowerCase()));
      if(option&&option!==input.value.trim()){ev.preventDefault();input.value=option;suggest()}return;
    }
    if(['ArrowUp','ArrowDown'].includes(key)){
      ev.preventDefault();historyIndex=clamp(historyIndex+(key==='ArrowUp'?-1:1),0,commandHistory.length);
      input.value=commandHistory[historyIndex]||'';suggest();
    }
    return;
  }
  if(overlay.open||ev.target.matches('input,textarea,select,[contenteditable]'))return;
  if((ev.ctrlKey||ev.metaKey)&&key.toLowerCase()==='k'){ev.preventDefault();handleAction('query');return}
  if(ev.ctrlKey||ev.metaKey||ev.altKey||ev.repeat&&id!=='chart')return;
  if(id==='chart'){
    const i=Number(ev.target.getAttribute('aria-valuenow'));
    if(['ArrowLeft','ArrowRight'].includes(key)){
      ev.preventDefault();pointHover(i+(key==='ArrowLeft'?-1:1));return;
    }
    if(key==='Enter'){ev.preventDefault();changeTime(windowStart()+i);return}
  }
  if(key===' '&&!ev.target.closest('button')){ev.preventDefault();handleAction('play')}
  else if(key==='ArrowRight'){ev.preventDefault();handleAction('advance:1')}
  else if(/^[1-8]$/.test(key))handleAction('tab:'+Object.keys(panels)[Number(key)-1]);
  else if(key==='?')handleAction('help');
});
overlay.addEventListener('cancel',ev=>{ev.preventDefault();handleAction('close')});
overlay.addEventListener('click',ev=>{
  if(ev.target!==overlay)return;
  const r=overlay.getBoundingClientRect();
  if(ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom)handleAction('close');
});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&timer){pause();render()}});
window.addEventListener('pagehide',pause);
render(!storageWarning);
if(storageWarning)toast(storageWarning);
if(g.closed)showReview();
