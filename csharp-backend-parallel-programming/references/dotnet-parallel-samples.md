# Parallel-Dotnet 示例提炼

本参考来自 `Parallel-Dotnet-master` 的示例目录。示例用于说明 API 形状和边界，控制台中的 `Thread.Sleep`、`Console.ReadKey`、静态共享对象和同步等待不能直接复制到 ASP.NET Core。

## 并行循环

- `Parallel.Invoke`、`Parallel.For`、`Parallel.ForEach` 会阻塞调用线程直到循环完成；异步请求中不要把它当作异步 I/O 调度器。
- `ParallelLoopState.Stop()` 表示尽快停止启动新的迭代；`Break()` 保留较小索引的处理机会，并通过 `LowestBreakIteration` 报告边界。两者都不能撤销已经开始的迭代，回调必须可重复、可取消或幂等。
- `ParallelLoopResult.IsCompleted == false` 只说明没有自然完成，可能是 Break、Stop、取消或异常；结合捕获的异常和取消来源解释结果。
- 使用 `Parallel.For` 的 `localInit`、局部状态和 `localFinally` 做线程/分区级归约，再用 `Interlocked` 合并少量结果，通常比每轮锁住共享总和更合适。聚合函数必须满足可结合性；浮点或非交换业务规则要说明顺序误差。
- `Partitioner.Create` 适合每项成本高、数据量大且可按范围切分的 CPU 工作；小任务或 I/O 工作会被分区开销抵消。用基准对比默认分区，不凭线程数判断收益。

## PLINQ

- `AsParallel()` 适合纯 CPU、独立、同步的查询；不要在 PLINQ 委托里调用 HTTP、数据库或修改普通集合。
- `.AsOrdered()` 保留输入顺序但可能降低吞吐；默认结果顺序不应成为 API 契约。`.ForAll` 是并行消费，输出顺序不可预测。
- `WithDegreeOfParallelism` 是该查询的局部预算；`WithExecutionMode(ForceParallelism)` 会强制并行，即使数据量很小，只有基准证明收益时才使用。`WithMergeOptions` 影响结果交付延迟和缓冲内存，不改变业务正确性。
- `WithCancellation` 的 token 只提供协作取消；枚举查询时等待并分类 `OperationCanceledException` 与 `AggregateException`。查询委托抛出的异常要保留上下文，不用 `AggregateException.Handle` 无条件吞掉。
- 并行 `Aggregate` 必须提供正确的 seed、局部累加、合并和最终转换；合并操作要满足结合性/交换性，或明确顺序敏感的限制。

## 协调原语

- `ContinueWith`/`ContinueWhenAll`/`ContinueWhenAny` 只在明确需要任务组合和调度选项时使用；现代业务代码优先 `await`、`Task.WhenAll`/`WhenAny`，并显式处理 antecedent 的 Faulted/Canceled 状态。
- `Barrier` 适合固定参与者反复通过多个阶段；参与者数量动态变化时使用 Channel 或任务编排。每个 `SignalAndWait` 都必须能在取消/异常路径收敛，否则全体永久等待。
- `CountdownEvent` 适合一次性计数闸门；创建任务后必须保证每个成功加入的工作项恰好 Signal 一次，并在异常/取消时仍释放等待者。异步代码优先 `Task.WhenAll`。
- `ReaderWriterLockSlim` 的读/写/可升级读锁必须成对 `try/finally` 退出；只在同步、读多写少且临界区短时使用。写锁升级可能阻塞，不能在锁内做网络、数据库或 `await`。
- `SpinLock` 适合极短同步临界区，持锁期间禁止阻塞、分配、I/O 和递归获取；使用 `lockTaken` 确保只释放已获得的锁。普通 `lock` 通常更安全。

## 异步边界

- `async void` 的异常不能由普通调用方等待；仅限 UI/框架事件处理器，并在处理器内部完成日志和错误边界。服务方法返回 `Task`。
- `ConfigureAwait(false)` 只控制 continuation 是否捕获上下文；它不提供线程安全，也不解决任务间的锁顺序。库代码可在不依赖上下文时使用，调用方仍须等待任务。
- `IAsyncEnumerable<T>` 适合流式结果和低内存处理，使用 `await foreach` 时传 `.WithCancellation(token)`；生产者和消费者都要定义结束、取消和部分结果语义。
- `IProgress<T>` 的回调可能在捕获的上下文执行；对后端进度更新做节流、限频和取消，避免每个元素触发日志或外部写入。
