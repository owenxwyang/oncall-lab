# 值班现场

**开票后，用户在选座页等不到确认。刚刚发布了新版本，你会马上回滚吗？**

这里有 20 个发生在虚构票务系统里的故障。你可以暂停时钟、翻日志、顺着请求 ID 查调用链，也可以执行有代价的处置。交班前，要拿出支持判断的证据，解释为什么排除了其他原因，并确认用户真的能完成操作。

[进入演练](https://owenxwyang.github.io/oncall-lab/) · [两分钟上手](https://owenxwyang.github.io/oncall-lab/两分钟上手.html) · [模拟原理](https://owenxwyang.github.io/oncall-lab/原理与简化说明.html)

[![值班现场的告警、业务指标和调查面板](evidence/desktop.png)](https://owenxwyang.github.io/oncall-lab/)

## 第一班怎么值

1. **先读告警。** 开局时间暂停。对照业务指标和近期变更，记下你想验证的第一个假设。
2. **沿一条请求追查。** 在「日志」里点请求 ID，打开瀑布图，找到最耗时的一段。用图钉标记证据，也找一处能排除其他解释的读数。
3. **决定怎么处理。** 处置台会显示每个操作的耗时与副作用。先保护用户，再做持久修复，最后撤回临时措施。
4. **验证恢复。** 观察完整窗口，写下交班小结。在复盘里对照每次操作与业务损失。

| 想练什么 | 可以从这里开始 |
| --- | --- |
| 区分流量上涨和代码退化 | 第 1 关「开票夜，选座页转个不停」 |
| 追踪异步链路 | 第 10 关「付款后迟迟等不到票」 |
| 验证重试与重复通知 | 第 12 关「一张票出现两次入场通知」 |

支持新手引导、自由排查和无提示考核。用数字键 1–8 切换观测面板，空格暂停或继续，⌘K 或 Ctrl+K 打开只读查询面板。练习进度保存在当前浏览器中，可以导出 JSON 备份。

<details>
<summary>查看排障过程的两张截图</summary>

从日志进入一条请求，检查各段调用的先后顺序和耗时。

![单次请求的调用链](evidence/traces.png)

修复后继续观察，确认业务指标恢复，再交班。

![恢复验证与交班](evidence/recovery.png)

</details>

## 本地运行与测试

直接打开仓库的 [index.html](index.html) 即可离线练习。所有关卡都在浏览器里计算，无需账号、服务器或外部接口。阅读源码和测试会提前看到答案。

```sh
git clone https://github.com/owenxwyang/oncall-lab.git
cd oncall-lab
python3 build.py
python3 verify.py quick
```

构建使用 Python 3.9+ 标准库，生成 `dist/index.html`。测试使用 Node.js 22+ 内置模块，不需要安装 npm 依赖。

| 命令 | 核对内容 |
| --- | --- |
| `python3 verify.py model` | 20 关的 240 条固定路线和 2,400 局随机演练，检查队列守恒、调用树和存档恢复 |
| `python3 verify.py browser` | 使用本机 Chrome 验证交互、布局和逐关交班。可用 `CHROME_BIN` 指定 Chromium 路径 |
| `python3 build.py index.html` | 从源码更新仓库根目录的在线演练入口 |

[查看原始验收记录](https://owenxwyang.github.io/oncall-lab/验收记录.html) · [查看逐关详解，含剧透](https://owenxwyang.github.io/oncall-lab/解答/逐关详解.html)

## 增加自己的关卡

从[第一关定义](src/01-first.js)了解告警、故障状态和操作选项。时间推进与事件更新见[仿真引擎](src/10-engine.js)，日志和指标由[观测模型](src/11-signals.js)生成。修改关卡后，在[测试路线](tests/routes.cjs)中补一条能用多个面板交叉验证的路径，再运行模型测试。

案例、指标、日志和操作结果均为教学模拟。评分依据预设状态和证据规则，无法评价自由文本中的完整推理。游戏不会连接或操作真实系统。
