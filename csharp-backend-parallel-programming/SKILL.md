---
name: csharp-backend-parallel-programming
description: "为 ASP.NET Core/.NET 后端设计、实现和审查多线程、异步并发与数据并行代码。用户提到 C# Task、TPL、Task.WhenAll/WhenAny/WhenEach、Parallel.For/ForEachAsync、PLINQ、Concurrent 集合、Channel、SemaphoreSlim、竞态、死锁、线程池、BackgroundService、取消或并发限制时使用；也用于把教学示例改造成有资源边界、异常语义、优雅关闭和可观测性的生产实现。不用于前端 JavaScript 并发、与 .NET 无关的并行题或没有并发问题的普通 CRUD。"
---

# C# 后端多线程与并行编程

把“同时做更多事情”拆成可验证的工作模型。先判断工作类型，再选择并发工具；每次实现都要交代并发上限、取消来源、异常语义、共享状态、生命周期和验证证据。

## 输入、输出与停止点

- 输入：目标框架、托管方式、调用链、依赖生命周期、数据规模、下游限额、顺序/幂等要求、现有代码和错误证据。
- 输出：模型选择、最小实现或审查意见，以及并发预算、取消路径、异常/部分成功语义、关闭流程和验证结果。
- 停止：缺少会改变模型选择的输入时先列出问题；发现普通集合跨线程写入、未等待后台任务、取消未传播、无界队列或 scoped 依赖越过请求生命周期时，先修复或明确阻断，不把代码标为生产就绪。
- 禁止：部署或发布外部系统；用 `Task.Run` 包装异步 I/O；裸 `catch` 吞异常；在 `lock` 中 `await`；把取消、超时和业务失败混写；用线程 ID 或偶然跑通证明正确性。

## 工作流

1. 读取目标项目的目标框架、ASP.NET Core 托管方式、依赖生命周期、入口到服务的调用链和现有异常处理中间件。确认请求取消、宿主停止和业务超时分别来自哪里。
2. 给工作分类：CPU 密集计算、异步 I/O、独立任务汇聚、生产者/消费者、定时后台任务，或需要互斥/限流的共享资源。若混合，分段说明边界。
3. 记录结果要求：是否必须保序、是否允许部分成功、是否幂等、是否需要首个结果、失败是否取消其余工作、提交点在哪里。
4. 选择模型：
   - 独立异步 I/O：先创建任务，再 `await Task.WhenAll`；需要逐个完成时用 `Task.WhenAny` 或 `Task.WhenEach`。
   - CPU 密集且迭代相互独立：`Parallel.For`、`Parallel.ForEach` 或 PLINQ；用 `ParallelOptions`/`WithDegreeOfParallelism` 明确预算。
   - 异步委托批量处理：优先 `Parallel.ForEachAsync`，把传入的 token 传到每个 I/O 调用。
   - 多生产者/消费者和背压：优先有界 `Channel<T>`；需要阻塞式同步集合时才用 `BlockingCollection<T>`。
   - 原子计数/交换使用 `Interlocked`；复合不变量用短临界区 `lock`/`Monitor`；异步等待资源用 `SemaphoreSlim`，不要在 `lock` 内 `await`。读多写少且临界区同步短时可评估 `ReaderWriterLockSlim`，升级读锁到写锁必须使用 `EnterUpgradeableReadLock` 并在 `finally` 退出；不要把它用于异步等待。
   - `SpinLock` 只适用于极短、无阻塞的同步临界区，并始终用 `lockTaken` + `finally` 释放；不用于 I/O、`await`、长计算或不确定竞争。`Barrier` 用于固定参与者的阶段同步，`CountdownEvent` 用于一次性等待计数归零；参与者退出、重复 Signal 或取消时要有明确处理。
   - 跨进程单实例才考虑命名 `Mutex`；普通请求内限流不要用它。
5. 实现资源控制：为每个外部依赖定义并发预算，避免把多个并行循环各自设置上限后造成总并发失控。优先使用共享 `SemaphoreSlim`、单一 `ParallelOptions` 或独立队列，并说明预算来源。
6. 沿调用链传播 `CancellationToken`。使用关联 CTS 合并请求取消和业务超时，释放 CTS；CPU 循环定期检查 token。取消不等于回滚，写操作要说明提交前后行为。
7. 处理异常：保留原始异常和任务上下文；`WhenAll`、Parallel 和消费者任务的异常都要被等待并分类。不要用裸 `catch` 把网络错误、业务失败和取消统一写成“超时”，也不要启动无人等待的 fire-and-forget 任务。
8. 对共享状态选择线程安全集合或消息传递。使用 `ConcurrentDictionary` 时优先 `TryGetValue`、`TryAdd`、`TryUpdate`、`GetOrAdd`、`AddOrUpdate`，不要用 `ContainsKey` 后再索引器读写制造检查与使用竞态。值工厂可能在锁外执行且在竞争下执行多次，必须无副作用、幂等且不能假设只创建一次；需要只初始化一次时使用惰性值或显式协调。`TryUpdate` 适合带旧值条件的原子替换，跨多个键的不变量仍需锁、事务或消息串行化；枚举期间允许并发修改，不能据此承诺快照或顺序。
9. ASP.NET Core 中，短任务在请求范围内完成；持续工作使用注册为 Hosted Service 的 `BackgroundService`，使用独立 scope 访问 scoped 依赖，在 `StopAsync` 中停止生产、完成 writer、等待消费者并记录未处理项。不要把请求 scoped 服务捕获到后台任务。
10. 验证编译和边界：正常完成、取消/超时、单项失败、多项失败、达到并发上限、队列完成、宿主停止、重复启动以及共享状态一致性。说明无法运行的检查和仍未证实的假设。
11. 并行循环需要提前停止时区分 `state.Stop()`（不再启动新的迭代）和 `state.Break()`（不再启动更大索引的迭代），检查 `ParallelLoopResult.IsCompleted` 与 `LowestBreakIteration`；异常、取消和已启动迭代的副作用必须单独处理。使用线程局部累加和 `localFinally` 汇总，避免在每次迭代争用共享锁；大数据集才考虑 `Partitioner`，用基准证明分区收益。

## 代码约束

- 使用 `HttpClient` 工厂或已注册客户端，不在每次循环中 `new HttpClient`；数据库上下文、事务和其他 scoped 资源不得跨线程共享，按项目支持的异步 API 传递 token。
- `Task.Run` 只用于明确的 CPU 隔离或兼容同步 API；不要用它包装本来就异步的 HTTP/数据库调用，也不要用 `Thread.Sleep` 模拟生产 I/O。
- 并行回调只能访问线程安全状态或线程私有状态。避免在回调中修改普通 `List<T>`、`Dictionary<TKey,TValue>` 或 UI/请求上下文对象。
- `Parallel.ForEachAsync` 的默认并发度不是外部服务的容量规划；根据下游限额、线程池和请求预算设置，并在测试中测量吞吐、延迟和拒绝率。
- 有界 Channel 使用 `WriteAsync`/`WaitToWriteAsync` 传递取消；生产者完成 writer，消费者用 `ReadAllAsync(token)` 退出。不要依赖 `Reader.Count` 判断完成，也不要让多个请求共享一个会被单次请求 `Complete` 的全局队列。
- `ValueTask` 只在同步完成比例高且调用约束明确时使用；不要重复 await 或把它长期保存。
- 不为“线程 ID 变化”推断并行正确性；以任务状态、结果、资源使用和时序证据判断。
- 业务库、服务层和 ASP.NET Core 入口不要使用 `async void`；除框架事件处理器外统一返回 `Task`/`Task<T>`，这样异常和取消能被调用方等待。库代码只有在不依赖上下文时使用 `ConfigureAwait(false)`；ASP.NET Core 通常没有 UI SynchronizationContext，不能把它当作修复共享状态或死锁的工具。
- 使用 `IProgress<T>` 报告进度时定义进度单位、节流和取消语义；不要在高频循环中无界日志或把进度回调当作事务提交。
- 避免在请求线程或异步服务中调用 `.Result`、`.Wait()`、`Task.WaitAll`；它们阻塞线程并可能造成线程池饥饿。无法避免的同步边界要隔离、限时并说明死锁风险。

## 输出要求

交付实现或审查意见时，按以下顺序给出：

1. 工作分类和选择的并发模型；
2. 并发/队列/超时预算及取消传播路径；
3. 代码或最小改动方案；
4. 异常、部分成功、提交边界和关闭行为；
5. 验证命令与结果，未验证事项和风险。

## 参考资料

- 读取 [并发模式与教学示例的生产化边界](references/parallel-patterns.md) 对照 TPL、PLINQ、Channel 和并发集合。
- 读取 [Parallel-Dotnet 示例提炼](references/dotnet-parallel-samples.md) 对照并行循环控制、线程局部归约、分区、PLINQ、协调原语和异步边界。
- 读取 [ASP.NET Core 后端检查清单](references/aspnet-backend-checklist.md) 处理请求取消、Hosted Service、scoped 依赖和关闭。
- 用户提供的课程源码是概念样例；示例中的固定延迟、控制台日志、裸 `catch`、无限消费循环、全局队列和 UI `Timer` 不能直接当作后端生产模板。
