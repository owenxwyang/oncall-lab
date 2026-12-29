// 一个请求只有一份 span 树。日志是 span 结束事件的投影，时间和耗时不再二次生成。
function traceAt(g,frame,scope,sample){
  const c=byId(g.id),{t,m}=frame, v=m.views[scope];
  if(!v||scope==='all'||!v.accepted)return null;
  const special=sample===1&&v.err>.6;
  const secondary=special&&frame.restored&&m.risk>0;
  const kind=secondary?'app':m.kind;
  const seedPart=(g.seed%65536).toString(16).padStart(4,'0');
  const rid=('r'+pad(c.id)+seedPart+(t+40).toString(16).padStart(2,'0')+scope+sample);
  const elapsed=special?Math.max(144,Math.round(v.p99*.96)):Math.max(72,Math.round(v.p50*(sample?1.12:.84)));
  const end=timeOf(c,t)-180-(scope.charCodeAt(0)-97)*460-(sample?0:5440);
  const begin=end-elapsed;
  const spans=[];
  const span=(name,svc,start,dur,parent,note='',critical=false)=>{
    const item={name,svc,start,dur,parent,note,critical,i:spans.length};
    spans.push(item);return item.i;
  };
  const status=special?(secondary?'503':m.status||'504'):'200';
  const root=span('POST '+c.route,'edge',0,elapsed,-1,'status='+status+' elapsed_ms='+elapsed);
  const recv=round(elapsed*(special&&kind==='body'?.76:.035));
  const send=special&&kind==='send'?Math.max(8,elapsed-recv-142):round(elapsed*.03);
  span('读取请求体','edge',0,recv,root,'read_ms='+recv,special&&kind==='body');
  const appTime=elapsed-recv-send;
  const routing=c.id===17&&m.readyPods<m.pods;
  const app=span(c.page,routing&&special?'router':c.svc,recv,appTime,root,
    'version='+(routing?(special?'waiting-for-ready':'v3.7'):v.version)+' group='+scopeName(c,scope)+' handler_ms='+appTime);
  const fan=recv+Math.floor(appTime*.05);
  const warm=Math.max(2,Math.min(24+scope.charCodeAt(0)%7,round(appTime*(special?.075:.21))));
  span('session.get','redis',fan,Math.max(1,round(warm*.6)),app,'hit=true');
  const fallback=!special&&sample===0&&(t+scope.charCodeAt(0))%4===0;
  const sideSpan=span('profile.read','member',fan,warm,app,fallback?'optional_avatar=absent fallback=default rows=1':'rows=1');
  const p=fan+warm+1, remain=recv+appTime-p;
  const part=secondary?'resource.queue':m.part, svc=routing&&special?'router':kind==='db'?'mysql':kind==='cache'?'inventory':kind==='mq'?'delivery':kind==='dependency'?m.dep:c.svc;
  const slow=round(remain*(special?.94:.7));
  if(special&&kind==='retry'){
    const batch=span('调用尝试组',c.svc,p,slow,app,'edge_rounds='+m.outer+' attempts='+m.retries+' total_cap='+m.attemptLimit);
    const width=Math.floor(slow/3);
    for(let k=0;k<3;k++)span(part+' #'+(k+1),m.dep,p+k*width,width-(k?8:1),batch,k?'attempt='+(k+1):m.line,k===0);
  }else if(special&&kind==='tx'){
    const tx=span('JDBC transaction',c.svc,p,slow,app,'connection=borrowed');
    span('UPDATE seat','mysql',p,6,tx,'rows=1');
    span(part,m.dep,p+7,Math.max(1,slow-12),tx,m.line,true);
  }else if(special&&kind==='mq'&&c.id===12&&m.duplicate){
    const write=round(slow*.21);
    span('dispatch.commit','mysql',p,write,app,'biz=E-69 channel=ch4 tag=27 commit=ok');
    span('channel.closed','broker',p+write,1,app,'biz=E-69 ack=missing');
    span(part,'delivery',p+write+1,slow-write-1,app,m.line+' tag=3',true);
  }else if(special&&kind==='mq'){
    const wait=round(slow*.72);
    span(part,'broker',p,wait,app,m.line,true);
    span('consumer.handle','delivery',p+wait,slow-wait,app,'ack_ms='+m.ackMs);
  }else{
    let note=secondary?'phase=secondary capacity=constrained':special?m.line:m.normal;
    if(c.id===18&&!special&&scope!=='c'&&sample===1)note='type=child age_band=absent parser=V37 validation=ok';
    span(part,svc,p,slow,app,note,special&&!['send','body'].includes(kind));
  }
  span('写回响应','edge',elapsed-send,send,root,'write_ms='+send+' upstream_ms='+appTime+(special&&kind==='send'?' '+m.line:''),special&&kind==='send');
  const main=spans.find(s=>s.critical)||spans.find(s=>s.name===m.part)||spans[2];
  for(const s of spans){
    s.at=begin+s.start+s.dur;
    s.level=special?(s.i===0?'ERROR':s.critical?'WARN':'INFO'):fallback&&s.i===sideSpan?'WARN':'INFO';
    s.msg=s.name+' · '+s.note+' duration_ms='+s.dur;
  }
  return {rid,scope,t,begin,end,elapsed,status,special,spans,main:main.i,sample,version:v.version};
}
function sampleWindow(g,sim,from,to,scope){
  const requests=[];
  for(let t=to;t>=from;t--){
    const frame=sim.at(t);
    if(!frame)continue;
    for(const s of scope==='all'?scopes.slice(1):[scope]){
      for(const i of [1,0]){
        const r=traceAt(g,frame,s,i);
        if(r)requests.push(r);
      }
    }
  }
  return requests.sort((a,b)=>b.end-a.end);
}
const seriesInfo={
  err:['业务失败率','%',2],p95:['P95 延迟','ms',0],q:['入口流量','次/s',0],good:['成功吞吐','次/s',0],
  p50:['P50 延迟','ms',0],p99:['P99 延迟','ms',0],cpu:['CPU 使用率','%',0],threadsQ:['任务排队','项',0],
  ready:['Ready','条',0],unacked:['Unacked','条',0],old:['老年代','MiB',0],dbCPU:['数据库 CPU','%',0],
  hit:['缓存命中率','%',1],origin:['回源','次/s',0],throttle:['限速周期占比','%',1],rss:['进程 RSS','MiB',0],
  ackRate:['确认速率','条/s',1],loss:['受影响','次/s',1],pause:['GC 停顿','ms',0],work:['请求 CPU','ms',1]
};
function point(f,s,k){
  const v=f.m.views[s];
  if(k in v)return v[k];
  return f.m[k];
}
const labels={
  traffic:'入口与基线',release:'近期变更',tail:'用户耗时',load:'服务吞吐',split:'分组对照',
  log:'异常日志',routine:'正常请求',noise:'附属日志',trace:'关键路径',branch:'普通调用段',
  cpu:'CPU 与请求成本',stack:'热点栈',heap:'JVM 堆',gc:'回收节奏',retain:'存活对象',
  threads:'线程状态',workpool:'执行器',connection:'连接池',boundary:'事务边界',
  query:'热点查询',plan:'执行计划',dbload:'数据库负载',locks:'等待关系',tx:'活动事务',victim:'冲突回放',
  hit:'访问与命中',evict:'内存与淘汰',key:'缺失分布',origin:'回源压力',ttl:'过期节奏',
  ready:'待投递',ack:'在途与确认',redelivery:'重投与效果',speed:'消费能力',contract:'投递约定',
  quota:'CPU 限额',mem:'容器内存',restart:'退出记录',probe:'健康检查',replica:'副本与调度',version:'运行版本'
};
const panelKeys={
  overview:['traffic','release','tail','load','split'],logs:['log','routine','noise'],traces:['trace','branch'],
  jvm:['cpu','stack','threads','workpool','connection','boundary','heap','gc','retain'],
  db:['dbload','query','plan','tx','locks','victim'],
  cache:['hit','key','ttl','evict','origin'],mq:['ready','ack','speed','redelivery','contract'],
  pods:['replica','quota','mem','restart','probe','version']
};
const panelOf=k=>Object.keys(panelKeys).find(p=>panelKeys[p].includes(k));
function facts(c,f,s){
  const {m,t,active:a}=f, v=m.views[s], pre=t<ONSET-1;
  const ref=round(c.base*(s==='all'?1:(m.canary?[.47,.47,.06]:[.35,.34,.31])[scopes.indexOf(s)-1]));
  const distribution=['a','b','c'].map(k=>k.toUpperCase()+' '+m.views[k].err+'%').join('  /  ');
  const lat=v.p50===null?'无受理样本':'P50 '+v.p50+' · P95 '+v.p95+' · P99 '+v.p99+' ms';
  return {
    traffic:[num(v.q)+' 次/s','同组基线 '+num(ref)+' 次/s · '+(v.q>=ref?'+':'')+round(100*(v.q/ref-1),1)+'%'],
    release:[pre?'上一轮例行巡检':c.change,pre?'暂无新变更':stamp(c,ONSET-1)+' · '+(a.fix||a.alt?'已执行后续变更':'变更记录')],
    tail:[lat,'受理失败 '+v.err+'% · P95 基线 '+c.p95+' ms'],
    load:[num(round(v.good,1))+' 次/s 成功','受理 '+num(v.accepted)+' · 受影响 '+num(v.loss)+' 次/s'],
    split:[distribution,'按路由组统计失败率 · '+m.shares.join(' / ')+'% 分流'],
    cpu:[v.cpu+'% · '+m.work+' ms/次','进程 CPU 占配额比 · 请求 CPU 均值'],
    stack:[m.stack,'热点帧占运行采样 '+m.hot+'% · 15 s 样本'],
    threads:['RUNNABLE '+m.running+' · BLOCKED '+m.blocked,'WAITING 类 '+m.waiting+' · 工作线程 '+m.threadMax],
    workpool:[m.threadBusy+' / '+m.threadMax+' 活跃 · '+m.threadsQ+' 排队','任务等待 P95 '+m.poolWait+' ms · 容量 '+(m.queueMax||512)],
    connection:[m.conn+' / '+m.connMax+' 已借出','借用 P95 '+m.borrow+' ms · 等待 '+(m.connWait||0)+' 个'],
    boundary:[m.txText,'持有连接 P95 '+m.tx+' ms'],
    heap:[m.heap+' / '+m.heapMax+' MiB','老年代 '+m.old+' MiB · 分配 '+m.allocated+' MiB/s'],
    gc:['Full GC '+m.gc+' 次/15 s','最长停顿 '+m.pause+' ms · G1 · 含年轻代'],
    retain:[m.retained,'存活集首位 · 老年代 '+m.old+' MiB'],
    dbload:['CPU '+m.dbCPU+'% · P95 '+m.dbP95+' ms','主库 · 活跃 SQL '+Math.max(1,round(m.dbCPU/5))+' 条'],
    query:[m.query,'样本耗时 '+m.dbP95+' ms · 返回/影响 '+m.rows+' 行'],
    plan:[m.key+' · 扫描 '+num(m.scan)+' 行','估算检查 '+num(m.estimate)+' · 实际输出 '+m.rows+' 行'],
    tx:[m.tx+' ms · '+m.txText,'请求内事务 P95 · 数据库执行 P95 '+m.dbP95+' ms'],
    locks:[m.waitTree,'当前锁等待 '+m.lock+' 个 · 箭头从等待方指向持有方'],
    victim:[m.dead+' 次回滚/15 s',m.victim||'无环路受害者 · 无内部重试'],
    hit:[(m.hit===null?'无访问':m.hit+'%')+' · '+num(m.reads)+' 次/s','同窗命中 / (命中 + 未命中) · 基线 98%'],
    key:[m.topKey+' · '+m.share+'%','未命中中 Top 1 占比 · '+num(m.distinct)+' 个不同键/15 s'],
    ttl:[num(m.expired)+' 个/s 自然过期',m.ttlText||'到期时间分散 · 过去 15 s'],
    evict:[num(m.memory)+' / '+num(m.memMax)+' MiB','物理 '+num(m.physical)+' MiB · 淘汰 '+num(m.evicted)+' 个/s'],
    origin:[num(m.origin)+' 次/s · P95 '+m.originP95+' ms',m.originText||'源站 inventory · 独立回源请求'],
    ready:[num(m.ready)+' 条 ready','发布 '+num(m.publish)+' · 投递 '+num(m.sendRate)+' 条/s'],
    ack:[num(m.unacked)+' 条 unacked','确认 '+num(m.ackRate)+' 条/s · 总信用 '+num(m.credit)+' 条'],
    redelivery:[num(m.redeliver)+' 条重投 · '+num(m.duplicate)+' 次重复效果','重入队 '+num(m.returned)+' 条/15 s · '+m.deliveryInfo],
    speed:[m.consumer+' 消费者 · 每批 '+m.batch,'投递能力 '+num(m.capacity)+' 条/s · 确认延迟 '+m.ackMs+' ms'],
    contract:[m.ackText,m.idempotent?'业务号去重已开':'未启用业务号去重'],
    quota:[m.limitCPU+' 核 · 限速周期 '+m.throttle+'%','宿主 CPU '+m.host+'% · 容器已用 '+v.cpu+'% 配额'],
    mem:['RSS '+num(m.rss)+' / '+num(m.memLimit)+' MiB','堆 '+m.heap+' MiB · 已追踪原生区 '+m.native+' MiB'],
    restart:[m.restarts+' 次重启',m.lastExit],
    probe:[m.probe,m.probeText||'startup → liveness / readiness'],
    replica:[m.readyPods+' / '+m.pods+' 就绪',m.sched],
    version:[v.version+' · '+scopeName(c,s),m.versionText||('组别失败率 '+distribution)]
  };
}
function pinData(g,sim,pin){
  const f=sim.at(pin.t),c=sim.c, {s,k}=pin;
  if(!f||!scopes.includes(s)||!Object.hasOwn(labels,k))return null;
  const panel=panelOf(k);
  if(panel==='logs'||panel==='traces'){
    const r=traceAt(g,f,s,pin.sample);
    if(!r||![0,1].includes(pin.sample)||!Number.isInteger(pin.i))return null;
    const sp=r.spans[pin.i];
    if(!sp)return null;
    const expected=panel==='logs'?logKey(r,sp):traceKey(r,sp);
    if(k!==expected)return null;
    return {title:sp.name,value:sp.msg,detail:r.rid+' · '+clockStr(sp.at,true)+' · '+sp.svc,panel};
  }
  const [value,detail]=facts(c,f,s)[k];
  return {title:labels[k],value,detail,panel};
}
function logKey(r,sp){return sp.critical?'log':!r.special&&(sp.i===r.main||sp.i===0)?'routine':'noise'}
function traceKey(r,sp){return sp.critical?'trace':'branch'}
function mark(g,sim,pin){
  if(g.closed)return '本轮已结束。';
  const i=g.pins.findIndex(p=>p.k===pin.k);
  const info=pinData(g,sim,pin);
  if(!info)return '无此样本。';
  if(i>=0){
    const old=g.pins[i];
    if(old.s===pin.s&&old.t===pin.t&&old.i===pin.i&&old.sample===pin.sample)g.pins.splice(i,1);
    else g.pins[i]=pin;
  }else{
    if(g.pins.length>=6)return '笔记已有 6 条。请先移除弱线索。';
    g.pins.push(pin);
  }
  return '';
}
