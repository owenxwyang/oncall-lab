register({
  id:18,title:'零星家庭票无法提交',topic:'版本与流量',page:'家庭套票',svc:'bundle',route:'/v4/bundle/submit',base:1240,p95:176,err:42.3,lat:1240,tail:2630,severity:'P2',
  brief:'大盘延迟接近平时，客服却连续收到带儿童票的订单失败截图。',change:'套票服务开启一小组体验流量',
  suspects:['所有路由组都有相同数据库慢查询','旧版所有家庭票均失败','入口流量导致全局饱和','新版处理儿童票可选字段时不兼容'],answers:[3],
  proof:['split','version','log','trace','tail','release'],against:['routine','traffic','dbload','quota','locks'],
  hints:['总览可能混合了不同人群。看失败率和 P99，再切换 A、B、C 实例。','对比相同输入在两个版本的表现，并保留新版本成功的正常请求。','C 组只有 6% 流量。异常集中在新版缺少可选年龄字段的儿童票。隔离体验流量后回滚或兼容字段。'],
  actions:[
    hold('隔离体验组','将特定家庭票输入临时路由到旧版实例。','旧版余量减少，体验功能暂停。'),
    fix('回滚套票体验组','将 C 组切回与 A、B 一致的已验证版本。','体验版促销展示暂停。'),
    alt('修复字段兼容性','在新版保留缺省字段的兼容分支，再验收两类输入。','需要重新验证成人票和儿童票的定价路径。'),
    trap('扩大体验流量','把 C 组流量比例由 6% 提至 30%。','异常输入会暴露给更多用户。',1),
    side('放宽客户端超时','延长所有套票请求的等待上限。','提交失败时用户等待时间增加。'),scale()
  ],
  why:'C 组只承接 6% 的流量，它的新版本只在儿童票缺少可选年龄字段时失败。旧版本能处理相同输入，新版普通输入也可成功。全局 P95 和均值很难呈现这个小群体的问题。',
  lesson:'灰度门槛按版本、输入形态与用户群体分组，校验兼容性和失败率的绝对差。对小样本保留明确的止损阈值。',
  pitfall:'在没有验证分组差异前扩大体验比例，会让同一个输入缺陷影响更多用户。延迟预算解决不了字段契约问题。',refs:['K3','T1','S1']
},(m,x)=>{
  m.canary=true;m.weight=x.trap?30:6;
  m.version=x.bad||x.t===ONSET-1?'v3.8':x.a.alt?'v3.8.1':'v3.7';
  m.versionText='A/B v3.7 · C '+m.version+' · C 分流 '+m.weight+'%';
  m.part='FamilyFare.decode';m.status='422';m.pressure=x.shock*(x.hold?.04:1);m.risk=x.side*.04;
  m.line='type=child age_band=absent parser=V38 validation=failed';
  m.normal='type=adult age_band=absent validation=ok';
});
register({
  id:19,title:'回执生成了，用户却拿不到',topic:'依赖与网关',page:'下载票据',svc:'invoice',route:'/v3/invoice/download',base:390,p95:218,err:16,lat:2170,tail:3440,
  brief:'订单页显示票据生成成功，下载界面却提示超时。小票据受影响较少。',change:'下载入口启用新版带宽模板',
  suspects:['生成器进行多层重试','网关向客户端写回时受速率策略限制','数据库在等待锁','上传请求体花掉了大部分时间'],answers:[1],
  proof:['trace','log','tail','release'],against:['dbload','locks','gc','traffic','connection'],
  hints:['服务端日志中的完成时间和用户等待的总时间，分别从哪里开始与结束？','在一条失败下载上比较读取请求体、上游处理与写回阶段，避免相加并行调用。','瓶颈在写回端。先隔离大票据，再回滚带宽模板，核对下载总时长和上游耗时的差距是否收敛。'],
  actions:[
    hold('隔离大票据','大票据改走延迟领取通道，优先小票据。','大文件暂时不能直接下载。'),
    fix('回滚下载带宽模板','恢复原写回限额，并校对各内容类型的匹配规则。','短期出口带宽使用会上升。'),
    alt('按文件类型修复限速','将误用的低速规则限定于归档通道，重新验证前台下载。','可能需要单独给大票据分配带宽。'),
    trap('重试票据生成','下载超时后再次调用已完成的票据生成器。','重复生成会挤占其他业务的处理预算。'),
    side('延长上游读取超时','只调整等待生成器返回的时间预算。','不能保证客户端仍愿意等待。'),scale()
  ],
  why:'同一请求的票据生成器很快返回，入口读取请求体也很短，耗时集中在网关向客户端写入响应。新版模板把小流量归档规则误用在前台，下载超出客户端预算。',
  lesson:'分别记录接入、请求体读取、等待上游、首字节和写回完成时间。总时间减上游时间还包含其他阶段，需要逐段佐证。',
  pitfall:'重复生成只会加重上游压力。仅看上游耗时无法判断客户端何时收到最后一个字节。',refs:['N1','N2','T1']
},(m,x)=>{
  m.kind='send';m.part='Invoice.generate';m.status='499';
  m.pressure=x.shock*(x.hold?.19:1)*(.87+.26*m.noise);
  m.normal='bytes=8192 upstream_status=200';
  m.line='bytes=524288 upstream_status=200 write_policy=archive';
  m.poolWait=x.trap?140:1;m.threadBusy=x.trap?39:14;
});
register({
  id:20,title:'终场前的两封告警',topic:'综合响应',page:'联票激活',svc:'activate',route:'/v5/pass/activate',base:920,p95:220,err:17.2,lat:1740,tail:3290,limit:52,budget:11,observe:6,answers:[1,3],
  brief:'联票详情变慢，激活回执又在积压。两条告警错开约一分钟，单独处理一条后仍需核对全链路。',change:'联票规则迁移 · 同窗调整回执批处理',
  suspects:['主库长事务持有热点写锁','规则读写键前缀不一致，缓存持续未命中','共享容器高频 Full GC 拖慢查询','回执批次缩小，消费能力落后于发布','全站入口流量翻倍','队列重复投递已经产生重复效果'],
  proof:['origin','key','hit','speed','ready','ack','dbload','log','trace'],against:['traffic','locks','gc','redelivery'],
  hints:['先确认两条时间线。有没有一个现象在另一个出现之前就已开始？','把缓存读写键、源站 QPS、共享库负载，与发布速率、每批条数、确认速率对照。至少各留一条直接证据。','先隔离共享库读写预算。对齐规则键前缀，并把回执批量恢复到验证值。两项都完成后撤回隔离，等积压排空再观察 90 秒。'],
  actions:[
    hold('隔离共享库读写预算','读侧启用保底快照，给回执写入保留并发。开启变更保护窗口。','非关键规则显示稍有延迟。两项修复完成前要维持隔离。'),
    fix('对齐规则键前缀','将规则读取端切换到与写入相同的键空间，分批加热。','恢复初期需要读取一小批旧规则。'),
    alt('恢复回执批量消费','把每批 4 条恢复至 32 条，按写入预算受控追赶。','批次变大会使短时写入量增加。',2),
    trap('加倍消费连接数','在现有批大小下把回执并发增加一倍。','与回源请求竞争同一个数据库，可能拖慢双方。'),
    side('仅延长规则有效期','将现有规则键的过期时间延长一倍。','旧数据可能被保留更长时间。'),scale()
  ],
  why:'新读端访问 rule:v4，写端仍在填充 rule:v3，持续未命中让共享库承受高读压。随后回执每批从 32 条降到 4 条，独立导致消费落后。读写争用又进一步压低确认能力。只修一侧，另一侧仍不达标。',
  lesson:'分别验收键空间契约与批处理容量。共享存储给读写留出独立预算，避免同窗上线，联合观察积压斜率、命中率和用户完成率。',
  pitfall:'盲目增加连接使小批量写与高频读争抢同一资源。隔离只是安全变更的前提，两侧修复后还要撤回保护、消化存量并验证连续稳定。',refs:['C1','Q2','Q3','S1']
},(m,x,p)=>{
  const read=x.bad,write=x.other&&x.age>=5;
  const over=read&&write&&!x.hold;
  m.hit=read?round(43+4*m.noise,1):98;
  m.topKey=read?'rule:v4:*':'rule:v3:*';
  m.share=3;m.distinct=read?628:29;
  m.origin=round(m.reads*(1-m.hit/100)*(x.hold?.16:1));
  m.originText=read?'读取 rule:v4 · 写入 rule:v3':'读写均为 rule:v3';
  m.dbCPU=clamp(round(15+m.origin/11+(write?13:2)+(over?14:0)+x.trap*20),0,100);
  m.dbP95=round(12+Math.max(0,m.dbCPU-45)**1.7);m.originP95=m.dbP95+12;
  m.query='SELECT policy FROM pass_rules WHERE zone=?';
  m.publish=round(m.q*.2);m.batch=write?4:32;
  m.capacity=write?(over?74:128):(read&&!x.hold?222:396);
  m.consumer=x.trap?12:6;
  if(x.trap)m.capacity=round(m.capacity*.76);
  m.ackCap=m.capacity;m.ackMs=round(170+m.dbP95*(write?1.1:.7));
  m.pressure=(read?.53:0)+(write?.39:0)+(over?.33:0);
  if(x.hold)m.pressure*=.22;
  m.kind=read?'cache':'mq';m.part=read?'rule.load':'activation.receipt';
  m.line=read?'key_read=rule:v4 key_write=rule:v3 hit=false db_p95_ms='+m.dbP95:
    'receipt_batch='+m.batch+' backlog_before='+(p?.ready||0);
  m.normal='activation=local receipt=ok';
});
