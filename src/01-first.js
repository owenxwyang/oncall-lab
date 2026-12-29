register({
  id:1, title:'开票夜，选座页转个不停', start: (19*3600+32*60)*1000,topic:'计算与调度',
  brief:'用户选好座位后迟迟收不到确认，部分请求超时。', change:'选座服务 v3.8 全量发布',
  page:'选座确认', route:'/v2/seats/confirm',base:1240,
  suspects:['新版在连座分配中反复遍历','开票流量激增压满服务','库存表写锁阻塞了确认','容器配额变小导致限速'],
  proof:['cpu','stack','trace','log','release'],against:['traffic','locks','quota'],
  hints:['看入口量和同一时段的处理成本，哪个先偏离正常值？','到 JVM 看线程与热点栈，再跟一条失败请求的慢段。','把版本时间线、连座路径的独占时间、线程采样串起来。用入口量作反证。先切换到基础选座，再回退版本。'],
  actions:[
    hold('关闭智能连座','保留基本选座，连座推荐改为顺序选择。','连座偏好暂时失效，部分用户需手动选座。'),
    fix('回滚选座版本','将 v3.8 的选座逻辑切回 v3.7。','短时双版本运行，撤下本次体验改动。'),
    alt('替换连座搜索器','切换到验过边界的有界搜索实现。','保留新版其他逻辑，搜索超过预算会降级。'),
    scale(),trap('增加工作线程','线程上限从 48 提高到 96。','线程竞争会增加，可能挤占处理时间。'),
    side('增加库存连接','将连接池上限从 32 提高到 48。','库存库需承担更多潜在并发。')
  ],
  why:'v3.8 在连续座位不足时反复扫描候选区。入口没有突增，单位请求计算成本却陡升。大量执行中的线程停在同一帧，串行分配段占据关键路径，库存查询很快。',
  lesson:'对稀疏座位图做最坏输入基准，给搜索设置迭代预算。灰度比较每请求 CPU 和尾延迟，越过阈值自动切回基础路径。',
  pitfall:'忙循环已经吃完计算预算。再开工作线程会增加抢占和调度，扩副本只能分摊压力。',refs:['J1','S1']
},(m,x)=>{
  const z=x.load;
  m.work=round(1.4+z*3.3,1);
  m.cpu=clamp(round(29+68*z+17*x.trap),7,100);
  m.running=round(6+39*z+41*x.trap);
  m.stack=z?'SeatGroup.nextBlock ← SeatGroup.search ← Confirm.run':'Confirm.run ← Booking.handle';
  m.hot=round(9+77*z);
  m.threadMax=x.trap?96:48;
  m.connMax=x.side?48:32;
  m.part='SeatGroup.search';
  m.line='layout=sparse group=4 iterations='+round(32+z*87500)+' cpu_ms='+round(1.6+z*23,1)+' mean_cpu_ms='+m.work;
  m.normal='layout=regular group=1 iterations=16';
});
