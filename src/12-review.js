// 只供交班复盘和离线解答调用。取告警窗口内的一条可查记录。
function reviewSample(g,sim,k){
  const p={s:'all',k,t:0};
  if(['logs','traces'].includes(panelOf(k))){
    const s=g.id===18&&k!=='routine'?'c':'a',sample=k==='routine'&&g.id!==18?0:1;
    const r=traceAt(g,sim.at(0),s,sample);
    if(!r)return null;
    Object.assign(p,{s,sample,i:r.main});
  }
  return pinData(g,sim,p);
}
function pinRole(g,sim,pin){
  const c=sim.c,f=sim.at(pin.t);
  if(!pinData(g,sim,pin)||pin.t<ONSET||f.active.stop||f.restored)return 'weak';
  if(c.id===18&&!['all','c'].includes(pin.s)&&!['routine','version','split'].includes(pin.k))return 'weak';
  if(c.id===20&&((f.active.fix&&['key','origin','hit'].includes(pin.k))||((f.active.alt||pin.t<ONSET+4)&&['speed','ready','ack'].includes(pin.k))))return 'weak';
  if(c.id===11&&pin.k==='ready'&&f.m.ready>100)return 'weak';
  if(c.id===2&&pin.k==='gc'&&!f.m.gc)return 'weak';
  if(c.id===16&&pin.k==='restart'&&!f.m.restarts)return 'weak';
  if(c.proof.includes(pin.k))return 'proof';
  if(c.against.includes(pin.k))return 'against';
  return 'weak';
}
function requirements(g,sim=simulate(g)){
  const n=new Set(g.pins.map(p=>panelOf(p.k))).size, missing=[];
  if(g.guess.length!==sim.c.answers.length)missing.push('选择 '+sim.c.answers.length+' 项待验证假设');
  if(g.pins.length<4||n<3)missing.push('从至少 3 个面板收集 4 条记录，包含反证');
  if(!sim.last.restored)missing.push('处理仍在影响服务的原因');
  if(!sim.last.clean)missing.push('撤回临时措施，恢复正常容量和入口');
  if(sim.last.streak<sim.c.observe)missing.push('连续稳定观察 '+sim.c.observe*TICK+' 秒');
  if(g.confirmed===null)missing.push('手动确认业务恢复');
  if(g.note.trim().replace(/\s/g,'').length<8)missing.push('填写至少 8 个非空白字符的复盘');
  return missing;
}
function grade(g,sim=simulate(g)){
  const {c,last}=sim,roles=g.pins.map(p=>pinRole(g,sim,p));
  const sources=new Set(g.pins.filter((p,i)=>roles[i]==='proof').map(p=>panelOf(p.k)));
  const correct=c.answers.filter(i=>g.guess.includes(i)).length;
  const against=roles.includes('against');
  const dualEvidence=c.id!==20||[['key','origin','hit'],['ready','speed','ack']].every(set=>g.pins.some((p,i)=>roles[i]==='proof'&&set.includes(p.k)));
  const strong=Math.min(dualEvidence?3:2,sources.size);
  const impact=Math.max(0,20-Math.floor(last.incident/(c.base*6))-Math.floor(g.t/8));
  const risks=g.ops.filter(o=>!o.undo&&(o.blocked||['stop','trap','side'].includes(o.key)));
  const debt=risks.reduce((n,o)=>n+(o.key==='stop'?7:o.key==='side'?2:4)-(g.ops.some(a=>a.undo&&a.key===o.key&&a.start>=o.end)&&!o.blocked?1:0),0);
  const stable=last.streak>=c.observe,confirmed=g.confirmed!==null&&stable;
  const parts=[
    ['用户保护',impact,20,'20 − ⌊接班后损失 '+num(last.incident)+' / '+num(c.base*6)+'⌋ − ⌊'+g.t+' / 8⌋'],
    ['根因判断',Math.floor(20*correct/c.answers.length),20,'命中 '+correct+' / '+c.answers.length+' 个独立原因'],
    ['证据链',strong*6+(against?4:0),22,strong+' 个关键来源 × 6，反证 '+(against?'4':'0')],
    ['操作与回退',Math.max(0,12-debt),12,'起始 12，风险净扣 '+debt+'（含回退减免）'],
    ['修复效果',(last.restored?10:0)+(last.health?6:0),16,'原因消除 '+(last.restored?10:0)+'，业务健康 '+(last.health?6:0)],
    ['稳定验证',(stable?6:0)+(confirmed?4:0),10,'观察 '+(stable?6:0)+'，确认 '+(confirmed?4:0)],
  ];
  const win=!['timeout','giveup'].includes(g.closed)&&!requirements(g,sim).length&&correct===c.answers.length&&strong===3&&against;
  const raw=parts.reduce((n,p)=>n+p[1],0)-g.hints*3;
  return {parts,roles,correct,strong,dualEvidence,against,win,raw,risks,debt,score:clamp(raw,0,win?100:69)};
}
function finish(g,giveup=false){
  if(g.closed)return '本轮已结束。';
  const need=requirements(g);
  if(!giveup&&need.length)return need.join(' · ');
  g.closed=giveup?'giveup':'submit';
  return '';
}
function solution(c){
  const actions=c.id===20?['hold','fix','alt','-hold']:['fix'];
  return actions.map(k=>(k.startsWith('-')?'撤回「':'「')+c.actions.find(a=>a.key===k.replace('-','')).name+'」').join(' → ');
}
function opText(c,o){
  const a=c.actions.find(a=>a.key===o.key);
  return (o.undo?'撤回 · ':'')+a.name+(o.blocked?'（变更被保护规则拦下）':'');
}
function parseQuery(input,reqs=[]){
  if(typeof input!=='string'||input.length>70)return null;
  const parts=input.toLowerCase().trim().split(/\s+/),cmd=parts[0],arg=parts[1];
  if(parts.length>2||!Object.hasOwn(queries,cmd))return null;
  if(cmd==='trace'&&arg){
    const r=reqs.find(a=>a.rid===arg);
    if(!r)return null;
  }else if(cmd==='logs'&&arg){
    if(!['info','warn','error'].includes(arg)&&!reqs.some(a=>a.rid===arg))return null;
  }else if(arg)return null;
  return {cmd,arg,panel:queries[cmd][1]};
}
const queries={
  metrics:['业务指标','overview'],logs:['结构化日志','logs','[级别或请求 ID]'],trace:['链路瀑布','traces','[请求 ID]'],
  threads:['线程与堆栈','jvm'],pool:['连接与执行器','jvm'],db:['事务与计划','db'],cache:['命中与回源','cache'],
  queue:['消息积压','mq'],pods:['资源与探针','pods'],help:['指令帮助','help'],history:['查询历史','history']
};
function validateGame(raw){
  const fail=()=>{throw Error('存档校验失败')};
  if(!raw||!Number.isInteger(raw.id)||!byId(raw.id)||!Object.hasOwn(modes,raw.mode)||typeof raw.mode!=='string'||
    !Number.isInteger(raw.seed)||raw.seed<1||raw.seed>999999||!Number.isInteger(raw.t)||raw.t<0||raw.t>byId(raw.id).limit||
    typeof raw.note!=='string'||raw.note.length>500||!Number.isInteger(raw.hints)||raw.hints<0||raw.hints>3||(raw.mode==='exam'&&raw.hints)||
    ![raw.pins,raw.guess,raw.ops].every(Array.isArray)||raw.pins.length>6||raw.ops.length>30||raw.guess.length>byId(raw.id).answers.length||
    ![null,'submit','giveup','timeout'].includes(raw.closed))fail();
  const g=game(raw.id,raw.mode,raw.seed);
  for(const o of raw.ops){
    if(!o||!Number.isInteger(o.start)||o.start<g.t||o.start>=raw.t||typeof o.undo!=='boolean')fail();
    g.t=o.start;
    if(execute(g,o.key,o.undo)||g.t!==o.end||g.ops[g.ops.length-1].blocked!==o.blocked)fail();
  }
  if(g.t>raw.t)fail();
  g.t=raw.t;g.closed=null;g.hints=raw.hints;g.note=raw.note;
  for(const i of raw.guess){
    choose(g,i);
  }
  if(g.guess.length!==raw.guess.length)fail();
  const sim=simulate(g);
  for(const p of raw.pins){
    const pin={k:p.k,t:p.t,s:p.s};
    if(typeof p.k!=='string'||!Number.isInteger(p.t)||p.t<FIRST||p.t>g.t||!scopes.includes(p.s))fail();
    if(p.i!==undefined){pin.i=p.i;pin.sample=p.sample}
    if(!pinData(g,sim,pin))fail();
    g.pins.push(pin);
  }
  if(new Set(g.pins.map(p=>p.k)).size!==g.pins.length)fail();
  if(raw.confirmed!==null){
    if(!Number.isInteger(raw.confirmed)||raw.confirmed>g.t||!sim.at(raw.confirmed)||sim.at(raw.confirmed).streak<sim.c.observe||g.ops.some(o=>o.end>raw.confirmed))fail();
    g.confirmed=raw.confirmed;
  }
  if((raw.closed==='timeout')!==(raw.t===sim.c.limit)||raw.closed==='submit'&&requirements(g,sim).length)fail();
  g.closed=raw.closed;
  return g;
}
function decode(raw){
  if(typeof raw!=='string'||raw.length>2e6)throw Error('存档过大');
  const d=JSON.parse(raw);
  if(!d||d.v!==SAVE_VERSION||!Number.isInteger(d.current)||!byId(d.current)||!Array.isArray(d.games)||d.games.length>cases.length||!Array.isArray(d.records)||d.records.length>80)throw Error('存档版本不匹配');
  const games=d.games.map(validateGame),records=d.records.map(validateGame);
  if(new Set(games.map(g=>g.id)).size!==games.length||!games.some(g=>g.id===d.current)||records.some(g=>!g.closed))throw Error('缺少本局');
  return {v:SAVE_VERSION,current:d.current,games,records};
}
