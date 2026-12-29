register({
  id:2,title:'每隔一会儿，票夹就卡住',topic:'JVM 与内存',page:'电子票夹',svc:'wallet',route:'/v3/passes/list',base:830,p95:145,err:9.4,lat:1130,
  brief:'刷新时会整批超时，稍等数秒又能打开。过去两分钟告警越来越密。',change:'票夹开启批量预览',
  suspects:['下游查询持续变慢','预览索引长期保留已完成对象','年轻代分配骤增但回收彻底','容器触发内存退出'],answers:[1],
  proof:['heap','gc','retain','log','trace','release','mem'],against:['dbload','restart','traffic'],
  hints:['切到老年代趋势，对比两轮停顿后内存回落的底部。','联合看存活对象、停顿日志和进程 RSS，检查容器有没有退出。','Full GC 后存活量仍逐轮上升。暂停预览止损，清理持有对象的索引并设置上限，再验证旧对象能被回收。'],
  actions:[
    hold('暂停预览生成','仅返回已有票面，关闭批量预览生成。','用户将看到默认缩略图，已保留的对象仍在。'),
    fix('限制预览索引','清理已完成会话，启用带容量上限的预览索引。','已有缩略图将按需重建。'),
    alt('回滚票夹版本','分批回退并排空旧实例的预览会话。','预览入口暂时失去批处理能力。'),
    trap('强制周期回收','每个采样窗追加两次完整回收。','长停顿会冻结所有应用线程。',1),
    side('增加回收工作线程','为回收阶段预留额外的工作线程。','业务计算可用时间下降。'),scale()
  ],
  why:'预览索引保留了已闭合会话的对象。分配率稳定，老年代和 GC 后存活集却不断增大，触发一连串昂贵的 Full GC。容器没有退出，数据库尾延迟也保持平稳。',
  lesson:'为索引加容量、水位和生命周期测试。长期比较同负载下回收后的存活集与对象构成，告警附上堆与 RSS 的分项。',
  pitfall:'仍可从索引到达的对象不能被正常回收。强制执行 Full GC 增加了整批停顿，单纯扩容只能减缓新对象累积。',refs:['J2','J4']
},(m,x,p)=>{
  if(x.live){
    m.old=x.bad?Math.min(1456,(p?.old||380)+round((112+10*m.noise)*(x.hold?.1:1)*(x.scale?.62:1))):Math.max(m.old,(p?.old||380)-500);
    m.heap=Math.min(1530,m.old+round(65+28*m.noise));
    m.rss=m.heap+470;
    const load=clamp((m.old-775)/615);
    m.gc=Math.floor(load*3.9)+x.trap*2;
    m.pause=round(9+load*(x.age%3===0?780:1060)*(x.side?.88:1)+x.trap*310);
    m.pressure=load*(x.hold?.62:1)*(.86+(x.age%3)*.13);
    m.healthyExtra=m.old<740&&!m.gc;
    m.cpu=round(29+load*49+10*x.trap);
    if(m.old>475)m.retained='PreviewIndex → ClosedSession · '+(m.old-380)+' MiB';
  }
  m.part=m.gc?'JVM.safepoint':'TicketView.read';
  m.line='G1 pause='+(m.gc?'Full':'Young')+' before_mib='+m.heap+' after_mib='+m.old+' pause_ms='+m.pause+' window_count='+m.gc;
  m.normal='ticket=view cache=warm';
});
register({
  id:3,title:'权益核销排起了长队',topic:'连接与事务',page:'权益核销',svc:'benefit',route:'/v1/benefit/apply',base:610,p95:196,err:17.4,lat:1530,scaleFactor:.75,
  brief:'前台核销断续报超时，座位仍然可查。合作方回执刚刚启用。',change:'新核销流程接入合作方回执',
  suspects:['主库已没有余量','主键定位变成全表扫描','核销事务持有连接等待远程回执','执行器上限过小'],answers:[2],
  proof:['connection','boundary','tx','log','trace','release'],against:['dbload','plan','locks'],
  hints:['区别借连接的耗时和 SQL 本身的执行耗时。','在链路里找事务的开始与结束，看看哪些动作夹在其中。','连接在远端回执期间一直被持有，数据库本身很闲。先用待核销保护，移出远程调用并保证补偿。'],
  actions:[
    hold('隔离合作方通道','慢通道仅登记待核销状态，其他核销继续。','部分用户需要等异步确认。'),
    fix('拆分核销事务','先写入待核销记录并提交，异步补齐远端回执。','引入短暂的待确认状态，失败时需要补偿。'),
    alt('回滚新版核销','恢复旧版的事务外预校验和幂等补偿。','新合作方权益稍后才能显示。'),
    trap('放大连接池','单组上限从 32 提高到 96。','并发连接可能占满共享库的会话预算。'),
    side('提高 SQL 超时','放宽数据库执行超时上限。','慢请求可能占用连接更久。'),scale()
  ],
  why:'新流程在本地事务中同步等待合作方。少数慢回执占住所有连接，后来的请求在借用时超时。主库执行快、无锁链，长事务的时间消耗在事务里的远端调用。',
  lesson:'为跨系统流程设计待处理状态、幂等键和补偿。持续监控借用等待、连接持有时间与数据库执行时间的差距。',
  pitfall:'只增加池容量会让更多请求同时等待合作方，并把风险转移给共享数据库。SQL 超时并不限制远端调用时长。',refs:['J5','M2','T1']
},(m,x)=>{
  const z=x.load;
  m.kind='tx';m.dep='partner';m.part='Partner.receipt';
  m.connMax=x.trap?96:32;
  m.conn=x.bad&&!x.hold?m.connMax:round(7+z*26);
  m.connWait=round(z*(x.trap?20:78));m.borrow=round(2+z*(x.trap?420:980));
  m.tx=round(18+z*1950);
  m.txText=x.bad?'BEGIN → 写入 → partner → COMMIT':'写入后提交 · 外部回执独立';
  m.stack=x.bad?'HikariPool.getConnection ← Redeem.apply':'Redeem.persist ← Redeem.apply';
  m.hot=round(10+70*z);
  m.threadBusy=Math.min(48,Math.round(12+42*z));
  m.dbCPU+=x.trap*25;
  m.pressure=z*(x.trap?.81:1);
  m.line='connection=held remote=partner tx_age_ms='+m.tx+' pool_pending='+m.connWait;
  m.normal='path=local partner=skip';
});
register({
  id:4,title:'周末场次翻不到下一页',topic:'查询与索引',page:'场次列表',svc:'shows',route:'/v2/shows/filter',base:740,p95:128,err:8.6,lat:1760,scaleFactor:1.04,
  brief:'按城市翻页明显变慢，场次详情依然秒开。运营刚导入了大批新场次。',change:'场次目录切换二期检索规则',
  suspects:['同一记录被持续加锁','上游等待连接泄漏','城市目录冷启动导致大量未命中','索引前缀不匹配，过滤前扫描过多'],answers:[3],
  proof:['plan','query','dbload','log','trace','release','connection'],against:['locks','hit','traffic'],
  hints:['详情和列表是否使用相同的查询？比较同一请求的执行段。','检查计划中的估算检查行数、样本扫描行数与真实输出。','只取 20 条却扫过大量其他城市记录。短期限制深翻页，再切到按城市和时间定位的访问路径。'],
  actions:[
    hold('限制深翻页','深页请求转到已生成的静态目录。','尾部页面可能有一分钟延迟。'),
    fix('切换复合索引计划','启用已验证的 city_id、start_at、id 复合索引路径。','计划重载期间缓存需要预热。'),
    alt('回滚场次查询','恢复旧版按城市游标读取的目录实现。','暂时失去新排序选项。'),
    trap('扩大分页上限','单次从 20 个场次增加到 100 个。','每次筛选需要读更多候选行。'),
    side('增加连接池','允许每组 64 个连接并发读取。','并发读可能扩大磁盘压力。'),scale()
  ],
  why:'新查询沿时间索引扫描，城市条件只能在取出候选行后过滤。热门时段大量记录来自其他城市，估算严重偏小，取少量结果也会占用大量读预算。详情的主键查询正常，等待图为空。',
  lesson:'用真实分布的脱敏合成样本验证访问路径，区分优化器估算和执行时的实际行数。上线前检查扫描放大率、排序和回表成本。',
  pitfall:'放大分页上限与增加并发都会抬升总读量。选择复合索引还要检查写入成本和其他过滤条件。',refs:['M1','M4']
},(m,x)=>{
  m.kind='db';m.part='shows.range';m.query='SELECT id FROM shows WHERE city_id=? AND start_at>? ORDER BY start_at LIMIT ?';
  m.rows=x.trap?100:20;m.key=x.bad?'idx_start':'idx_city_start_id';
  m.scan=x.bad?round((69400+m.noise*5500)*(x.trap?2.6:1)):m.rows+3;
  m.estimate=x.bad?310:24;
  const z=x.load*(m.scan/71000)**.36;
  m.pressure=z;m.dbCPU=clamp(round(18+z*76+x.side*13),10,100);
  m.dbP95=round(14+z*1560);m.tx=m.dbP95+5;
  m.connMax=x.side?64:32;m.conn=round(8+22*z);m.borrow=round(2+z*120);
  m.line='key='+m.key+' rows_examined='+m.scan+' rows_sent='+m.rows+' filter=city';
  m.normal='page=first key=PRIMARY rows_sent=1';
});
register({
  id:5,title:'包厢最后一排卖不出去',topic:'连接与事务',page:'锁座提交',svc:'reservation',route:'/v4/seat/lock',base:490,p95:174,err:18.2,lat:1830,scaleFactor:1,
  brief:'同一批次的包厢提交在等待，散座一直很快。客服看到最后几张余票仍可用。',change:'包厢对账任务切入晚间批次',
  suspects:['批次事务长时间占用热点库存行','多个事务互相成环并频繁回滚','缓存满后不断驱逐座位信息','所有写请求同时激增'],
  proof:['locks','tx','connection','boundary','log','trace','release'],against:['victim','evict','traffic'],
  hints:['检查等待是否集中到同一行，哪一个事务最早开始？','比较等待图和冲突回放。单向等待链会很长，却不一定有死锁受害者。','确认批次 T41 的归属。先隔离包厢写入，再终止本批并切成短事务，核对锁队列消退。'],
  actions:[
    hold('隔离包厢请求','包厢转候补登记，保留散座入口。','包厢用户延后得到结果。'),
    fix('终止并拆分对账批次','核对 T41 的业务归属后模拟回退该批，按小批次重新对账。','需要重做未提交的对账工作，回退期间仍会等待。',3),
    alt('切换对账快照','有序结束当前批次，转入只读快照，差异另行修正。','报表将短暂落后于在线余票。'),
    trap('延长锁等待','等待上限由 2 秒增至 12 秒。','更多工作线程和连接会等待同一资源。'),
    side('增加写入并发','将提交并发从 24 提至 40。','热点行前会出现更多排队。'),scale()
  ],
  why:'对账批次 T41 在长事务中占住包厢库存记录。T57 等它，T63 又等 T57。最长持有时间持续增长，等待图没有闭环，也没有死锁回滚。散座访问不同记录。',
  lesson:'减少事务内批量工作，按稳定顺序分片。为批任务设置可回退边界，监控最长持锁时间和等待图的扇入。',
  pitfall:'延长等待不会释放锁，反而把更多连接困在等待图中。终止长事务也有回退代价，需要先确认归属与业务补偿。',refs:['M2','M3']
},(m,x)=>{
  const z=x.load;
  m.kind='db';m.part='seat.update';m.query='UPDATE seat_group SET free=free-1 WHERE id=?';
  m.lock=x.bad?round(4+z*(12+x.age*1.8)+x.trap*25+x.side*11):0;
  m.waitTree=x.bad?'T63 → T57 → T41 · 包厢 B09':'无等待边';
  m.txText=x.bad?'最老 T41 · '+(x.age*TICK+18)+' s · reconcile':'短批对账';
  m.tx=round(21+z*1900);m.dbP95=round(14+z*1870);m.conn=round(8+m.lock*.77);
  m.borrow=round(3+Math.max(0,m.lock-29)*17);m.connWait=Math.max(0,m.lock-24);
  m.pressure=z*(.82+clamp(x.age/20)*.4);
  m.line='group=B09 wait_for=T41 blocker_age_s='+(x.age*TICK+18)+' waiters='+m.lock;
  m.normal='group=R26 updated=1';
});
register({
  id:6,title:'换座订单偶发回到原位',topic:'连接与事务',page:'座位互换',svc:'exchange',route:'/v2/seat/exchange',base:560,p95:154,err:11.5,lat:910,scaleFactor:1.05,
  brief:'互换座位有时显示已撤回，立刻再试又成功。入口请求数没有明显变化。',change:'双人换座入口面向全部场次',
  suspects:['后台任务长期持有一行不提交','请求体上传太慢','相反加锁次序成环，立即重试放大冲突','容器内存不足重启'],answers:[2],
  proof:['victim','query','log','trace','release','workpool'],against:['restart','traffic','locks'],
  hints:['查看单位业务引发的数据库尝试数。事故期间当前等待图也可能为空。','对照受害事务回放和重试日志，区分历史环路与持续持有者。','A→B 和 B→A 的顺序冲突会被数据库选牺牲事务打断。先收紧重试，再统一资源获取顺序。'],
  actions:[
    hold('限制冲突重试','每个换座只允许一次带退避的重试。','部分用户会较早收到稍后再试。'),
    fix('按座号统一加锁顺序','两条业务分支按相同座号顺序锁定，失败使用有限退避。','需要同步两种换座入口的执行规则。'),
    alt('改为分区串行交换','对同场次互换操作按分区有序执行。','同一场次的并行吞吐上限降低。'),
    trap('增加立即重试','每条分支最多立即重试五次。','冲突密集时数据库操作量会显著增加。',1),
    side('延长锁超时','将锁等待阈值由 2 秒调整至 8 秒。','被阻塞的请求释放得更晚。'),scale()
  ],
  why:'互换的两条路径分别先拿 A 或 B，再等待另一资源。数据库发现环路后回滚牺牲事务，所以当前等待图可能已无边。立即重试把偶发冲突扩散成持续竞争。',
  lesson:'所有写入方遵守一致的资源次序，缩短事务。按业务键保证幂等，重试整个事务并设置限额和退避。保留受害者回放。',
  pitfall:'延长锁等待不会消除环路。立即重试次数越多，越容易与仍在进行的事务再次冲突。',refs:['M3','R1']
},(m,x)=>{
  const z=x.load*(.72+.48*m.noise);m.pressure=z;
  m.kind='db';m.part='exchange.retry';m.query='UPDATE seats SET owner=? WHERE seat_id=?';
  m.rows=m.scan=m.estimate=1;m.retries=x.bad?(x.trap?6:x.hold?2:4):1;
  m.dead=round(z*21*m.retries);m.dbCPU=clamp(round(24+z*53+x.trap*13),10,100);
  m.dbP95=round(17+z*60);m.tx=round(27+z*980);
  if(x.bad)m.victim='T81 持 A 等 B，T82 持 B 等 A · T82 回退';
  m.threadsQ=round(8+z*199);m.poolWait=round(z*215);
  m.line='trx=82 previous=1213 rolled_back=true lock_order=B,A attempts='+m.retries;
  m.normal='lock_order=A,B attempts=1';
});
