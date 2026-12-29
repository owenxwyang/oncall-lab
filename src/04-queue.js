register({
  id:10,title:'付款后迟迟等不到票',topic:'异步交付',page:'出票回执',svc:'issue',route:'/v2/issue/receipt',base:465,p95:235,err:14.3,lat:1240,tail:3160,scaleFactor:.65,
  brief:'支付已成功，出票回执越来越晚。值班群询问还能否按时入场。',change:'夜场启用高清票面渲染',
  suspects:['确认帧丢失导致大量在途','投递渠道反复断开并重投','出票处理能力低于持续发布速率','缓存读请求大幅增加'],answers:[2],
  proof:['ready','speed','trace','log','workpool','release','stack'],against:['ack','redelivery','hit','dbload'],
  hints:['把已发布、已投递、已确认三个计数放在同一 15 秒窗口。','区分排队等待领取和已经领取等待确认。确认和投递接近，ready 却持续上涨吗？','高清渲染使单批处理变慢。临时切回基础票面，恢复并发消费，直到积压真正消退。'],
  actions:[
    hold('切到基础票面','将装饰渲染从首轮出票中剥离。','部分电子票暂时只有基础版式。'),
    fix('调整消费并发与渲染分工','将渲染移至独立队列，恢复 8 个出票消费者。','旧任务排空前仍有延迟，需限制渲染资源。'),
    alt('回滚票面渲染','恢复快速渲染器并启用受控追赶消费。','高清版式延后交付。'),
    trap('提高预取数量','将单消费者预取窗口扩大四倍。','已领取消息可能停留在消费者内存中。',1),
    side('增加发布并发','开启额外发布线程并放宽上游批量。','生产端与消费者的速率差可能扩大。'),scale('临时增加工作副本')
  ],
  why:'高清渲染占用了出票工作线程。持续发布速率高于投递与确认速率，增长主要在 ready。确认紧跟投递，重投很少，已领取的消息并没有大量滞留。',
  lesson:'按最长可接受出票时延设置积压年龄告警，估计净排空速率。将可延迟的渲染与核心出票分离，并限制并发对数据库的冲击。',
  pitfall:'增大预取只能把一部分消息从 ready 挪到 unacked。没有增加真正的处理能力，也无法追上持续发布。',refs:['Q1','Q2','Q3']
},(m,x,p)=>{
  m.kind='mq';m.part='issue.await';m.publish=round(m.q*.4)+x.side*32;
  m.consumer=x.bad?(x.scale?9:5):8;
  m.capacity=x.bad?(x.hold?252:x.scale?218:118+round(m.noise*8)):376;
  m.ackCap=x.bad?m.capacity:402;m.credit=x.trap?8192:2048;
  if(x.trap){m.capacity+=85;m.unconfirmedTarget=1550}
  m.pressure=x.bad?clamp((p?.ready||0)/4500)*(.62+.33*m.noise)*(x.hold?.35:1):0;
  m.threadBusy=x.bad&&!x.hold?47:24;m.threadsQ=x.bad?round(60+223*m.pressure):6;
  m.poolWait=round(24+465*m.pressure);
  m.stack=x.bad&&!x.hold?'TicketRaster.paint ← Delivery.handle':'Delivery.ack ← Delivery.handle';
  m.hot=x.bad?68:17;
  m.ackMs=x.bad?round(290+m.pressure*130):145;
  m.line='stage=await_ticket publish_s='+m.publish+' render_capacity_s='+m.ackCap+' queue_before='+(p?.ready||0);
  m.normal='stage=issued format=basic';
});
register({
  id:11,title:'通知显示发送中',topic:'异步交付',page:'到场提醒',svc:'notice',route:'/v3/notices/status',base:360,p95:184,err:12.5,lat:1430,tail:2850,
  brief:'大量用户已看到提醒，状态页却一直显示发送中。消息看板的首个数字并不大。',change:'提醒服务开启批次回调',
  suspects:['发送进程没有领取消息','消费结束后的确认回调卡住','缓存自然过期导致通知查询超时','入口新请求持续翻倍'],answers:[1],
  proof:['ack','speed','contract','log','trace','stack','workpool'],against:['ready','traffic','redelivery','ttl'],
  hints:['已经发到用户端，状态却未完成。除 ready 外，你还会看哪个数量？','比较投递和确认速率，再看看消费者回调线程的工作位置。','确认事件堵在批次回调，信用耗尽后才轮到 ready 增长。先限制新领取，修复确认派发并受控消化在途。'],
  actions:[
    hold('收紧投递窗口','压低新批次登记速率，为旧回调保留处理线程。','新提醒会延后发送，积压可能转到待投递。'),
    fix('恢复确认派发','修复回调执行器，按已提交的投递标签补发确认。','恢复期会突发处理旧回调，须观察在途量。'),
    alt('回滚批次确认','恢复逐条确认并有序处理未完成回执。','增加确认帧数量，短时网络预算升高。'),
    trap('同时重启消费者','关闭全部现有消费通道后重新建连。','尚未确认的消息会重入队，可能产生大量重投。',1),
    side('提高预取信用','允许消费者持有更多未确认消息。','消费者和代理都将占用更多内存。'),scale()
  ],
  why:'消费者已领取并处理大部分提醒，确认派发线程却在等批次回调，导致投递快、确认慢。最初 ready 很低，unacked 正在爬升。信用用尽后才会看到 ready 也增加。',
  lesson:'分开监控投递速率、确认速率、在途水位与回调年龄。按通道管理投递标签，恢复时先核对业务提交，保留幂等保护。',
  pitfall:'同时关闭全部通道会让未确认消息重新入队。扩大预取只会推迟信用耗尽，不能代替成功确认。',refs:['Q1','Q2','Q3','Q4']
},(m,x,p)=>{
  m.kind='mq';m.part='notice.receipt';m.publish=round(m.q*.22);m.capacity=x.hold?34:304;
  m.ackCap=x.bad?(x.hold?39:12):460;m.credit=x.side?32768:16384;
  m.returnN=x.since('trap')===1?(p?.unacked||0):0;
  m.ackMs=x.bad?round(500+1000*(p?.unacked||0)/Math.max(1,m.publish)):122;
  m.pressure=x.bad?clamp((p?.unacked||0)/6400)*(x.hold?.3:1):0;
  m.ackText=x.bad?'处理完成 → 批次回调等待 · 确认受阻':'已处理事件逐条确认';
  m.stack=x.bad?'ReceiptBatch.await ← AckRunner.flush':'AckRunner.flush';
  m.threadsQ=x.bad?round(100+m.pressure*345):1;
  m.poolWait=x.bad?round(810*m.pressure):0;m.hot=x.bad?73:12;
  m.line='sent=true callback=pending oldest_ms='+m.ackMs+' ack_capacity_s='+m.ackCap;
  m.normal='sent=true receipt=ok';
});
register({
  id:12,title:'一张票出现两次入场通知',topic:'异步交付',page:'入场通知',svc:'dispatch',route:'/v1/admit/notify',base:540,p95:158,err:7.5,lat:720,tail:1660,
  brief:'客服收到重复通知投诉。订单系统显示每个业务号只支付一次。',change:'入场消息迁移到新发送器',
  suspects:['只增加了队列等待时间','支付服务为同一业务号发布两次','数据库死锁重试了全部写入','提交后丢失确认，重投没有业务去重'],answers:[3],
  proof:['redelivery','contract','trace','log','query','tx','release'],against:['victim','locks','traffic','ready'],
  hints:['区分重复投递和重复效果。对比同一业务号的写入、通道和投递标签。','找出先提交还是先断开。重投前原写入是否已经完成？','按业务号对已提交记录去重，再恢复确认。只调整确认时机会留下漏发或重复的风险。'],
  actions:[
    hold('隔离重复发送','疑似重投进入人工核对缓冲，保留原始业务号。','需要稍后核对缓冲中的通知。'),
    fix('启用业务幂等并修复确认','对业务号做原子去重，复核历史提交后恢复确认。','短期增加去重记录和查询开销。',3),
    alt('回滚至幂等发送器','恢复旧版已发送账本、提交后确认和补偿任务。','需要同步新旧账本中的已完成事件。'),
    trap('断开并重新投递','批量断开通道，重投未确认任务。','若原业务已经提交，用户可能再次收到通知。',1),
    side('增加发送端并发','增加发送处理器，不改变确认及业务键策略。','更多并发可能放大重复效果。'),scale()
  ],
  why:'同一业务号首次插入已提交，确认到达代理前通道中断。新通道重投时发送器缺少业务幂等保护，又写入一次。订单只支付一次，重复发生在消费侧。',
  lesson:'将去重键和业务效果放进同一个原子边界。先完成可靠写入再确认，依旧要容忍重复投递。历史重复通知还需离线核查。',
  pitfall:'重连和再投递可能重放已经成功的写入。提前确认又会留下丢失业务效果的窗口，单靠传输语义不能保证业务只生效一次。',refs:['Q1','Q4','M3']
},(m,x,p)=>{
  m.kind='mq';m.part='notice.redelivery';m.status='409';
  m.publish=round(m.q*.25);m.capacity=x.side?442:335;
  m.returnN=x.bad?round((x.trap?210:105)+m.noise*24+x.side*21):0;
  m.unconfirmedTarget=x.bad?260:48;m.idempotent=!x.bad||!!x.hold;
  m.dupe=m.idempotent?0:1;m.pressure=x.load*.69;
  m.deliveryInfo=x.bad?'原通道中断 · 已有提交':'按业务号幂等';
  m.ackText=x.bad?'提交 → 通道断开 → 未收到确认':'业务号核对 → 提交 → 确认';
  m.query='SELECT effect_id FROM dispatch WHERE biz_id = ?';
  m.key='idx_biz';m.rows=m.scan=m.estimate=x.bad&&!x.hold?2:1;
  m.txText=x.bad?'E-69 · 已提交 '+m.rows+' 条发送记录':'E-69 · 已有结果可复用';
  m.line='biz=E-69 publish=1 prior_commit=true channel=ch4→ch9 redelivered=true effects='+m.rows;
  m.normal='biz=E-70 publish=1 redelivered=false effects=1';
});
