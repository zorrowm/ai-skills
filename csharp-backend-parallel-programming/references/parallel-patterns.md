# 并发模式与教学示例的生产化边界

本参考提炼自用户提供的 C# 并行编程课程源码（Task/async、`Task.WhenAll`/`WhenAny`/`WhenEach`、`Parallel.*`、PLINQ、Concurrent 集合、Channel、竞态和死锁示例）、用户给出的 TPL 文章链接及新增的 ConcurrentDictionary 参考链接。微信文章在当前环境触发了访问验证，因此把可由 .NET API 契约确认的内容作为主依据；如项目目标框架不同，先核对实际 API。

## 模型选择

| 场景 | 首选 | 关键边界 |
| --- | --- | --- |
| 多个独立 HTTP/数据库调用 | 创建任务后 `Task.WhenAll` | 共享取消、下游并发预算、聚合异常；不要每项 `await` 后再启动下一项 |
| 只要最快结果 | `Task.WhenAny` 或 `Task.WhenEach` | 明确是否取消慢任务、如何处理失败首个完成项、如何释放响应 |
| CPU 密集迭代 | `Parallel.For/ForEach` 或 PLINQ | 回调同步、状态线程安全、取消、保序和度量；不要并行化很小或强依赖顺序的工作 |
| 异步迭代 | `Parallel.ForEachAsync` | 每项 token 传给 I/O；并发度必须符合下游容量；等待返回的 ValueTask |
| 多生产者/消费者 | 有界 `Channel<T>` | 背压、writer 完成、消费者退出、宿主停止、消息重试和幂等 |
| 快速线程安全容器 | `ConcurrentQueue/Bag/Stack/Dictionary` | 单次操作安全不代表复合业务操作原子；结果仍可能无序 |
| 复合临界区 | `lock`/`Monitor` | 临界区短且无异步等待；避免锁顺序反转 |
| 异步限流 | `SemaphoreSlim` | `WaitAsync(token)` 后用 `finally` Release；不要超额 Release |

## 从示例到后端的修正

- 课程中用 `Thread.Sleep` 表示耗时；服务代码应使用真实异步 API并传 token。CPU 工作才考虑 `Task.Run` 或 Parallel。
- `Task.WhenAll` 的取消示例能展示超时，但生产代码必须区分请求断开、业务 deadline、宿主停止和下游错误，并报告哪些任务已提交结果。
- `Parallel.ForEachAsync` 示例可展示 `MaxDegreeOfParallelism`，但多个循环并行启动时每个循环的上限会叠加；需要一个共享预算。
- PLINQ 的 `.AsOrdered()` 保留输入顺序但可能降低吞吐；`.ForAll` 的输出顺序不应作为 API 结果契约。只在 CPU 密集、纯函数式转换上使用。
- `ConcurrentDictionary<TKey,TValue>` 的成员操作是线程安全的，但这不等于业务操作序列自动原子。用 `TryGetValue` 代替 `ContainsKey` + 索引器；用 `TryAdd` 表达“仅当不存在时添加”，用 `TryUpdate(key, newValue, comparisonValue)` 表达基于旧值的条件替换，用 `AddOrUpdate` 表达单键更新。
- `GetOrAdd`/`AddOrUpdate` 的 `valueFactory`/`updateValueFactory` 可能在内部锁外执行，并且在竞争下多次执行；委托不得承担发送消息、写库、递增计费或其他一次性副作用。若构造成本高，缓存 `Lazy<T>` 或用外部协调来保证一次初始化；即使字典只保存一个值，也不能把工厂执行次数当作一次。
- 索引器写入会无条件添加或覆盖，不能替代“比较后更新”；需要防止旧结果覆盖新结果时用 `TryUpdate`、版本号比较或 `AddOrUpdate` 中的版本规则。跨多个键、计数器和字典值之间的不变量仍需锁、事务或单线程消费者。
- `Count`、`IsEmpty`、`Keys`、`Values` 和枚举只适合观测或诊断，不能作为随后操作的安全闸门；并发修改时不要依赖遍历顺序或把枚举当作业务快照。需要一致视图时先复制到不可变快照或在外部同步。
- 字典中的值对象本身不因容器线程安全而线程安全。若 value 是可变 DTO、列表或集合，仍要使用不可变对象、专用并发集合或同一同步策略保护内部字段。
- `Channel<T>` 的无界/有界选择决定内存风险。关闭时先停止生产，再 `TryComplete`，等待所有消费者；每个请求创建的队列由请求拥有，应用级队列由 Hosted Service 拥有。
- `BlockingCollection<T>.GetConsumingEnumerable` 必须配合 `CompleteAdding` 和取消；消费者不能用 `while (true)` 轮询空集合，否则会泄漏线程和任务。
- 教学代码中的 `catch { ...超时... }` 会隐藏业务异常、网络错误和取消；生产代码只捕获能处理的异常，并保留 `Exception` 作为日志上下文。
- 竞态示例说明 `count++` 不是原子操作；`Interlocked` 只适合单变量原子更新，不能自动保护多个字段的一致性。死锁示例说明互相等待任务或锁顺序会让整个请求永不完成。

## 最小骨架

```csharp
public async Task<IReadOnlyList<Result>> LoadAsync(
    IReadOnlyList<string> keys,
    CancellationToken requestToken)
{
    using var timeout = CancellationTokenSource.CreateLinkedTokenSource(requestToken);
    timeout.CancelAfter(TimeSpan.FromSeconds(5));
    using var limiter = new SemaphoreSlim(8);

    async Task<Result> LoadOneAsync(string key)
    {
        await limiter.WaitAsync(timeout.Token);
        try
        {
            return await _client.LoadAsync(key, timeout.Token);
        }
        finally
        {
            limiter.Release();
        }
    }

    var tasks = keys.Select(LoadOneAsync).ToArray();
    return await Task.WhenAll(tasks);
}
```

骨架仍需按项目补充输入校验、重试预算、结果去重/排序、日志和错误映射；`SemaphoreSlim` 的范围应覆盖一个业务操作而不是全局无限期持有。
