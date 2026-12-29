register({
  id:13,title:'优惠试算赶不上倒计时',topic:'计算与调度',page:'优惠试算',svc:'pricing',route:'/v2/quote/estimate',base:980,p95:190,err:13.8,lat:1520,tail:2690,
  brief:'用户还没看到最终价格，保留名额的倒计时就已经结束。后台正在生成促销报表。',change:'促销报表迁移到统一执行器',
  suspects:['慢报表占满共享线程，在线任务排队','数据库扫描放大','缓存内存不足','客户端请求体传输变慢'],
  proof:['workpool','stack','threads','trace','log','release'],against:['dbload','evict','traffic','quota'],
  hints:['比较提交时间、开始执行时间和执行本身用时。','对照活跃线程、队列长度和栈摘要。在线任务在等哪个共享资源？','等候比执行久得多，报表任务占据工作线程。先暂停报表，再隔离执行器并限制排队。'],
  actions:[
    hold('暂停促销报表','停止接收非实时的报表任务，保留在线试算。','分析报表会晚一个周期更新。'),
    fix('隔离执行器并限制排队','为在线试算保留独立的工作线程和有界短队列。','过载时后台任务会延后，部分请求需要快速失败。'),
    alt('回滚报表调度','恢复报表的独立调度通道，按剩余时间跳过过期工作。','历史报表需要重新排期。'),
    trap('只加大等待队列','队列容量由 512 调至 2048，线程数不变。','队尾任务可能在开始执行前就已超时。',1),
    side('提高请求超时','把内部超时延长到 5 秒。','超过用户倒计时的任务仍会执行。'),scale()
  ],
  why:'后台报表与在线试算共享执行器，大量慢任务占住线程。试算进入工作线程后很快结束，绝大部分时间耗在队列里。CPU、资源限速与数据库负载不足以解释这段等待。',
  lesson:'拆分前台和后台执行器，为排队设置独立预算。监控排队分位数、拒绝数和队头年龄，过期任务及时取消。',
  pitfall:'队列扩大可以减少当下拒绝，却没有提升服务速率。更多过期任务被接纳，真实用户等待反而增加。',refs:['J3','J1','S1']
},(m,x,p)=>{
  m.queueMax=x.trap?2048:x.fixed?96:512;
  const net=x.bad&&!x.hold?(x.scale?12:68)+x.side*18:-305;
  m.threadsQ=clamp((p?.threadsQ||3)+net,2,m.queueMax);
  m.poolWait=round(m.threadsQ*(x.bad?2.85:.85));
  m.pressure=clamp(m.poolWait/1490,0,1.42);
  m.threadBusy=x.bad&&!x.hold?48:round(16+m.pressure*26);
  m.stack=x.bad&&!x.hold?'ReportFile.await ← SharedPool.run':'LiveQuote.run ← PricingPool';
  m.hot=x.bad?79:16;m.part='executor.queue';
  m.healthyExtra=m.threadsQ<30;
  m.line='queue_wait_p95_ms='+m.poolWait+' run_ms=21 active='+m.threadBusy+' queue='+m.threadsQ+'/'+m.queueMax;
  m.normal='fast_path=true run_ms=19';
});
register({
  id:14,title:'一处变慢，全站都在等',topic:'依赖与网关',page:'结算报价',svc:'checkout',route:'/v4/checkout/price',base:730,p95:208,err:21.5,lat:1930,tail:3370,scaleFactor:1.09,
  brief:'最初只有联票报价偶发超时，一分钟后普通结算也开始变慢。',change:'联票通道切换结算策略',
  suspects:['缓存满引起持续淘汰','用户刷新量上涨九倍','主库写锁阻塞结算','慢报价依赖被两层立即重试放大'],answers:[3],
  proof:['trace','log','workpool','stack','tail'],against:['traffic','locks','evict','dbload'],
  hints:['从第一条超时开始，按时间看哪个下游最先变慢。','把链路中同一依赖的连续尝试次数和日志里的外层次数相乘，与入口量对比。','quote-hub 首次尝试就慢，网关和结算都在重试。先收紧总尝试预算，再隔离慢分区并只保留单层有限退避。'],
  actions:[
    hold('收紧入口重试预算','关闭入口的自动补试，慢通道快速返回暂不可用。','部分联票暂时只能稍后再试。'),
    fix('切走慢分区并统一重试','报价改走健康分区，只保留结算层有限退避和截止时间。','备用容量有限，切换时需要观察尾延迟。'),
    alt('降级并回滚报价路由','恢复可用的旧报价路径，熔断失败分区并限制尝试次数。','新联票定价策略延迟上线。'),
    trap('增加网关重试次数','入口最多尝试五轮，每轮继续触发内部重试。','一次失败可能转化为更多下游调用。',1),
    side('提高联票超时上限','放宽单次报价的等待上限。','挤占整个请求剩余的时间预算。'),scale()
  ],
  why:'quote-hub 的一个分区先变慢。结算层每轮最多三次尝试，外层再执行三轮，一次请求最多形成九次调用，压满共享工作线程。外部流量并没有九倍增长。',
  lesson:'在一层设置总重试预算，使用有上限的退避和抖动。传递端到端截止时间，区分原始错误、首次调用与重试负载。',
  pitfall:'同时增加多层重试会乘法放大请求。只延长超时还会占用连接与线程，拖慢正常通道。',refs:['R1','T1']
},(m,x)=>{
  const outer=x.bad?(x.hold?1:x.trap?5:x.age<3?1:3):1;
  m.retries=x.bad?3:1;
  const factor=outer*m.retries;
  m.kind='retry';m.dep='quote-hub';m.part='quote-hub.price';
  m.pressure=x.bad?(.1+factor*.1)*(.84+.2*m.noise):0;
  m.outer=outer;m.attemptLimit=factor;
  m.stack=x.bad?'QuoteClient.await ← RetryLoop.execute':'Checkout.price';
  m.threadBusy=clamp(10+factor*4,0,48);
  m.threadsQ=round(250*m.pressure);m.poolWait=round(740*m.pressure);m.hot=x.bad?74:11;
  m.line='peer=quote-hub group=east first_timeout=true edge_rounds='+outer+' inner_attempts='+m.retries+' total_cap='+factor;
  m.normal='peer=quote-hub group=west attempts=1';
});
register({
  id:15,title:'换机后高峰更早到了',topic:'容器资源',page:'入场码校验',svc:'gate',route:'/v2/gate/verify',base:878,p95:126,err:12.8,lat:870,tail:1780,
  brief:'场馆入口扫描变慢，集群看板却显示节点还有大量空闲。',change:'校验服务应用轻量资源模板',
  suspects:['单次校验出现计算热循环','容器 CPU 上限过低，周期性被限速','宿主机处理器已饱和','执行器等待数据库行锁'],answers:[1],
  proof:['quota','cpu','trace','log','release','workpool'],against:['locks','traffic','stack','gc'],
  hints:['注意 CPU 百分比的分母，宿主与容器看到的是同一份预算吗？','比较单位请求 CPU 用时、容器核数上限和被限速周期占比。','降配后容器提前用完预算。暂时隔离非核心计算，再把 CPU 上限恢复到验证过的范围。'],
  actions:[
    hold('暂停辅助校验','保留必需票码校验，延后场馆统计与非实时汇总。','场馆统计展示将有延迟。'),
    fix('恢复 CPU 资源上限','恢复每个副本 2 核的运行预算。','资源请求增大，更新前需确认节点余量。'),
    alt('回滚资源模板','恢复旧版的资源请求和 CPU 上限。','需要逐组滚动替换工作负载。'),
    trap('增加校验并行线程','工作线程从 48 增至 96，资源预算不变。','更多就绪线程竞争相同的 CPU 时间。'),
    side('只提高调度请求','仅提高工作负载 request，保持 limit 不变。','占用更多调度余量，存在调度延迟。'),scale()
  ],
  why:'容器模板把 CPU 上限降到每副本 0.4 核。宿主机有空闲，容器却频繁用尽周期预算。单次校验的 CPU 用时没有同步增长，墙钟时间被限速等待拉长。',
  lesson:'结合容器配额、被限速周期占比、宿主负载和单位工作成本评估资源。按峰值验证容量，逐步发布资源模板。',
  pitfall:'增加线程会加剧调度竞争。只提高 request 并不会自动提高容器 limit。限速周期占比也不等于损失的 CPU 时间比例。',refs:['K1','J1']
},(m,x)=>{
  const z=x.load*(.9+.17*m.noise);
  m.limitCPU=x.bad?.4:2;m.work=1.55;m.host=round(26+8*m.noise);
  m.throttle=round(clamp(1+z*72+x.trap*14,0,99),1);
  m.cpu=clamp(round(23+z*80),10,100);
  m.part='verify.wall';m.threadMax=x.trap?96:48;m.running=round(6+z*28+x.trap*29);
  m.stack='GateCheck.verify ← Entry.run';m.hot=19;
  m.threadsQ=round(z*218);m.poolWait=round(670*z);
  m.pressure=clamp(m.throttle/74-.014,0,1.2);
  m.line='quota_mcpu='+round(m.limitCPU*1000)+' cpu_ms=1.55 throttled_period_pct='+m.throttle+' worker=gate';
  m.normal='cpu_ms=1.55 fast=true';
  if(x.side)m.sched='调度 request 0.4 核 · 上限未随之增加';
});
register({
  id:16,title:'票面合成偶尔从头开始',topic:'JVM 与内存',page:'票面合成',svc:'render',route:'/v1/render/card',base:370,p95:242,err:15.2,lat:1330,tail:2760,
  brief:'合成大尺寸票面时连接偶尔断开，重试后进度丢失。堆监控还没有到红线。',change:'合成器启用高分辨率图层',
  suspects:['老年代泄漏触发连续 Full GC','入口 CPU 限速','图层缓冲推高进程内存，超过容器上限','启动探针始终未通过'],answers:[2],
  proof:['mem','restart','heap','log','trace','release','retain'],against:['gc','quota','traffic','probe'],
  hints:['把上一次退出原因与当前进程读数分开看。重启后内存可能已经下降。','对比堆使用、进程 RSS 和容器上限。图层缓冲是否都计入 Java 堆？','上一轮接近上限后发生 OOMKilled，老年代却平稳。限制图层并发，给堆外和系统保留空间。'],
  actions:[
    hold('切到低分辨率','大图改为低分辨率首屏预览，减少并发缓冲。','用户暂时无法获取高清预览。'),
    fix('约束堆外图层缓冲','限制并发、复用直接缓冲并校准堆内外预算。','大图合成吞吐会略有下降。'),
    alt('回滚图层合成器','恢复低内存分块渲染版本，排空旧工作负载。','高清叠层能力暂停。'),
    trap('扩大 Java 堆','将堆上限增加到 2048 MiB，容器上限保持不变。','可留给缓冲和线程栈的空间更少。'),
    side('增加回收频次','每个窗口增加一次堆回收。','增加停顿，外部图层分配器不一定释放。'),scale()
  ],
  why:'图层缓冲和其他非堆分配推高进程驻留内存。之前的容器因内存限制遭到 OOM 终止，重启后 RSS 又从较低位置增长。Java 堆和老年代并未接近自身上限。',
  lesson:'同时监控 cgroup 内存、RSS、堆、线程栈和直接缓冲。NMT 并不覆盖全部本地分配。为图层管线设置并发和字节预算。',
  pitfall:'盲目增大堆上限可能挤压非堆内存余量。仅依据退出码 137 也不能断定 OOM，这里需结合退出原因和峰值记录。',refs:['K1','J4','J2']
},(m,x,p)=>{
  m.heapMax=x.trap?2048:1376;m.memLimit=2048;
  m.heap=round(635+65*m.noise+x.trap*185);
  const cycle=(x.age-1)%3,kill=x.bad&&!x.hold&&(cycle===2||x.trap&&cycle===1);
  m.native=x.bad&&!x.hold?round(545+cycle*225):335;
  m.rss=m.heap+m.native+138+(x.bad&&!x.hold?round(220+cycle*77):0);
  m.restarts=(p?.restarts||0)+(kill?1:0);
  if(kill){m.rss=1090;m.native=246;m.readyPods=m.pods-1}
  m.rss=Math.min(2040,m.rss);
  if(m.restarts)m.lastExit='OOMKilled · 137 · 上次 cgroup 峰值 2,068 MiB';
  m.pressure=x.load*(kill?1.28:cycle===0?.59:.91);
  m.gc=x.side;
  m.part='render.buffer';m.status='502';
  m.line='buffer=direct layers=8 prior_exit='+(m.restarts?'137':'none')+' rss_mib='+m.rss+' heap_mib='+m.heap;
  m.normal='layers=1 preset=thumb';
});
register({
  id:17,title:'新场馆迟迟接不上流量',topic:'容器资源',page:'场馆导航',svc:'venue',route:'/v1/maps/section',base:650,p95:147,err:16.4,lat:1060,tail:2180,
  brief:'新场馆地图刚发布，部分分区反复显示暂不可用。旧版实例仍能响应。',change:'地图服务换用新的离线索引',
  suspects:['冷启动长于存活检查容忍时间','就绪失败本身直接重启进程','宿主机内存不足杀死容器','启动后发生数据库死锁'],
  proof:['probe','restart','replica','log','trace','release'],against:['mem','victim','quota','gc'],
  hints:['检查副本从被调度到退出的时间。是否有任何一次完成索引加载？','注意 startup、liveness、readiness 的职责差异。把重启周期同实际预热用时对照。','存活检查在 30 秒杀死需要 55 秒预热的实例。先把入口留给旧实例，用启动探针保护预热，等新副本真正就绪。'],
  actions:[
    hold('隔离未预热分区','暂将可兼容的场馆请求留给健康的旧实例。','旧实例余量下降，新地图更新暂缓。'),
    fix('增加启动保护','启用 75 秒启动探针预算，通过后才启用存活和就绪检查。','故障启动的识别可能延后，需要等待新实例预热。'),
    alt('回滚地图索引','恢复 12 秒内可加载的旧索引，逐组验证就绪。','新场馆部分路标延迟出现。'),
    trap('只放宽就绪检查','把 readiness 的容忍时间改为 90 秒，维持原存活检查。','未预热实例仍可能被存活检查重启。'),
    side('提高内存上限','增加 512 MiB 容器预算，保持探针配置。','额外占用节点余量。'),scale()
  ],
  why:'索引需要约 55 秒才能加载。缺少启动保护时，存活探针在 30 秒判定失败并触发重启，预热总被打断。就绪检查负责是否分流，单独放宽它不会阻止存活重启。',
  lesson:'根据慢启动分位数设计 startupProbe 窗口，区分启动、存活、就绪三种条件。验证真实预热完成信号和滚动更新容量。',
  pitfall:'若复制同一错误模板，新副本仍过不了预热。只调整就绪检查无法改变存活检查的重启行为。',refs:['K2','K1']
},(m,x,p)=>{
  const warming=!!x.a.fix&&x.since('fix')<=4;
  m.restarts=(p?.restarts||0)+(x.bad&&x.age%2===0?1:0);
  if(m.restarts)m.lastExit='Liveness failed · 运行 30 s · 非 OOM';
  m.memLimit+=512*x.side;
  if(x.bad||warming){
    const elapsed=warming?Math.min(54,(x.since('fix')-1)*15+5):(x.age%2?15:0);
    m.readyPods=2;
    m.probe=(warming?'startup 校验中':'liveness 3 × 10 s')+' · 未就绪';
    m.probeText='已加载 '+elapsed+' s / 预计 55 s · '+(warming?'启动预算 75 s':'startup 未配置');
    m.sched='已调度 · 新分区等待地图索引';
    m.versionText='A/B 旧版在线 · 新版尚未就绪';
  }
  m.pressure=warming?(x.hold?.16:.48):x.shock*(x.hold?.21:1);
  m.healthyExtra=!warming;
  m.part='route.wait';m.status='503';
  m.line='partition=new endpoint_ready=false warmup_est_s=55 restarts='+m.restarts+' probe='+ (warming?'startup':'live');
  m.normal='partition=legacy endpoint_ready=true';
});
