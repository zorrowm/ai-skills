# 请求取消、超时与后台任务

## 适用范围与来源

本文用于新增或修改 ASP.NET Core 异步请求、数据库访问、外部 HTTP、流式处理、长循环及后台任务时的实现和检查。

参考：[How to Use CancellationToken in ASP.NET Core Without Leaving Work Running](https://www.c-sharpcorner.com/article/how-to-use-cancellationtoken-in-asp-net-core-without-leaving-work-running)，读取日期：2026-11-02。以下将文章的协作取消原则适配到本 Skill 的 SqlSugar 分层及 Hprose 双入口；EF Core 示例不代表目标项目已安装 EF Core。

## 请求边界与逐层传递

- Controller Action 或 Minimal API 使用框架绑定的 `CancellationToken`，或在 HTTP 入口读取 `HttpContext.RequestAborted`。客户端断开被服务器检测到、网络故障及请求中止都可能触发取消，不等于用户主动关闭页面。
- 将 token 沿 Controller → Service → Repository / 数据库、HTTP、文件和流操作逐层传递，包括分页的 count 与数据查询、多次读写及重试中的等待。服务通过显式参数接收 token，避免依赖 `HttpContext`。
- 内部调用链优先把 token 设为必传参数，让遗漏在编译期暴露；已有公共接口需要兼容时可保留旧签名并委托给新实现，或按项目约定使用可选参数。不要为了省改调用点就在请求路径改用 `CancellationToken.None`、`default` 或新的无关联 token。
- Hprose 入口不保证像 HTTP Action 一样注入 token，也不保证能序列化该技术参数。先核对实际框架的绑定、远程方法暴露和取消协议；必要时保留原 RPC 签名，通过入口适配调用内部可取消实现，避免把 token 重载意外暴露成新 RPC 方法。无法获得远程取消信号时说明限制，不宣称已支持客户端取消。
- token 是协作信号；只增加参数或在调用前检查一次，不能中断已经开始且不观察 token 的操作。

## 数据库与外部 I/O

- 使用当前 ORM、驱动和目标框架实际支持的异步取消 API。EF Core 常见接口有 `ToListAsync(token)`、`FirstOrDefaultAsync(predicate, token)`、`SaveChangesAsync(token)`；只在项目确实使用 EF Core 时采用。
- SqlSugar 项目先检查当前包版本的真实方法签名及其取消机制。若通过客户端 / ADO 上下文设置取消状态，核对该状态的生命周期，避免在共享客户端上改变 token 影响并发请求；不能凭 EF Core 的签名假设 SqlSugar 有同名重载。
- 库不支持取消时记录明确缺口，使用有依据的命令超时、批量规模限制等控制成本；这些措施不等价于请求取消。不要用 `Task.Run` 包装同步数据库 / I/O 来伪装成可取消的异步调用。
- HttpClient 通过现有工厂或类型化客户端复用；发送请求与读取响应内容均传 token。使用 `ResponseHeadersRead` 时，后续流读取 / 复制也必须传递 token，并正确释放响应和流。
- `Task.Delay`、文件异步读写、`CopyToAsync`、异步枚举等使用目标框架支持的取消参数；枚举可使用 `.WithCancellation(token)`，同时确认底层迭代器实际观察该信号。
- `WaitAsync(token)` 或 `WhenAny` 可以停止等待，不能据此声称底层任务已停止。所有已启动任务仍需有明确的等待、异常观察和资源生命周期。
- 数据库和远程服务对取消的响应可能延迟或不支持；HTTP 调用被取消也不代表下游服务已撤销处理。

## 超时与取消来源

需要同时响应客户端中止和业务超时时，关联两个来源，并释放自行创建的 CTS；不要释放框架拥有的来源。

```csharp
/// <summary>在报表时限内生成当前报表。</summary>
/// <param name="requestToken">HTTP 入口传入的请求中止令牌。</param>
/// <returns>包含报表内容的文本；取消或超时时不返回业务结果。</returns>
public async Task<string> GenerateAsync(CancellationToken requestToken)
{
    // 时限来自项目配置；示例值不应作为所有接口的固定标准。
    using var timeoutSource = new CancellationTokenSource(TimeSpan.FromSeconds(10));
    using var linkedSource = CancellationTokenSource.CreateLinkedTokenSource(
        requestToken, timeoutSource.Token);

    // GenerateCoreAsync 仍需将此 token 传给每项数据库与 I/O 操作。
    return await GenerateCoreAsync(linkedSource.Token);
}
```

此代码片段假设类内已有 `GenerateCoreAsync(CancellationToken)`；按实际返回类型和配置修改。

- 区分客户端中止、应用时限、HttpClient 超时及宿主停止；处理取消异常时检查原始 token / CTS 状态。若多个来源同时触发，按既定优先级分类，不凭异常类型推断唯一原因。
- 协调应用时限、HttpClient 超时、数据库命令超时和已有超时中间件，避免多处任意叠加；总预算应覆盖重试、退避及多次调用。
- 已取消的操作不作为瞬时故障继续重试；正常重试也要传 token 并限制次数和预算。

## 异常、日志与响应

- 预期取消通常让 `OperationCanceledException`（包括派生的 `TaskCanceledException`）沿请求管线传播；只在需要清理、分类或记录时捕获。捕获后用 `throw;` 保留取消语义，不转成成功、空列表、`false` 或通用业务失败。
- 自定义异常过滤器、中间件及宽泛的 `catch (Exception)` 要先识别本操作的已知取消来源。未知来源的取消仍需调查，不能把所有取消异常都静默当作客户端断开。
- 对已知的正常请求中止采用项目约定的低级别日志或指标，避免统一记为服务器错误。应用超时是否报警取决于服务约定。
- 客户端已断开时不再尝试写普通错误响应；响应已开始时也不能重写状态码或响应体。应用超时且响应仍可写时，才按已有异常处理契约映射响应。
- 不为套用示例固定返回 499、408 或 504，也不在 XML / Swagger 中承诺处理管线未实现的状态码。

## 长循环、并发与资源回收

- CPU 密集计算和长循环在开始时及合适的批次边界调用 `ThrowIfCancellationRequested()`，检查频率兼顾取消延迟和计算开销。给 `Task.Run` 传 token 并不会中断已运行的委托，委托本身仍需观察 token。
- 并发子任务传递同一操作 token，并等待 / 观察全部已启动任务；`Task.WhenAll` 自身不会在一个任务失败后自动取消其他任务。需要联动时显式使用关联 CTS，取消后仍等待其余任务收尾。
- 在 `using`、`await using` 或 `finally` 中释放 scope、响应、流、CTS 和连接；scope 释放前完成依赖它的异步操作。关键清理不能因复用已取消 token 而被跳过，应采用独立且有上限的清理策略。

## 写入一致性与不可取消边界

- 取消不保证事务回滚，也不证明写入未生效。提交时、远程写入时或提交响应丢失时，最终状态可能未知；通过实际事务范围、幂等键、状态查询、对账或补偿策略处理。
- 开始可取消写入前检查 token，明确业务提交点。提交成功后不再仅因请求已取消而把业务结果宣称为失败并诱发重复写入。
- 提交后必须完成的通知、审计或一致性动作使用可靠的持久化交接机制，例如与业务写入同事务的 outbox；仅在明确的短时收尾范围内使用独立有界 token。不要在提交后继续无条件使用请求 token，也不要用全局 `CancellationToken.None` 掩盖整个操作的取消。
- 回滚、补偿和事务释放遵循实际驱动 API，不能承诺取消会自动撤销外部副作用。

## 后台任务的独立生命周期

- 区分“只为当前响应工作”和“接受后必须继续”的任务。后者可靠入队后返回任务标识，响应形式沿用项目契约；需要跨进程重启存活时使用持久队列或任务系统。
- 后台执行使用 worker 的停止 token、任务取消策略和任务时限，不沿用原请求的 `RequestAborted`；入队前的接收阶段仍可使用请求 token，明确入队成功的交接点。
- 不在请求内用 `_ = SomeAsync()`、`async void` 或无人等待的 `Task.Run` 承担必须完成的业务。后台 worker 创建自己的依赖作用域，不捕获 `HttpContext`、请求 scope 或即将释放的数据库连接。
- worker 的异常、失败重试、状态记录和宿主停止均由任务系统管理；仅换成独立 token 不构成可靠后台任务。

## 按变更范围验证

选择实际涉及的场景，观察工作是否停止、资源是否释放及写入最终状态；只断言“抛出取消异常”不足以证明没有遗留工作。

| 场景 | 预期行为 / 验证证据 |
| --- | --- |
| 请求开始前 token 已取消 | 不启动后续昂贵工作，不返回假成功 |
| 数据库查询中断开请求 | token 到达实际命令；观察数据库活动和连接释放，报告驱动不支持或取消延迟 |
| 外部 HTTP 的等待 / 响应体读取被取消 | 两阶段均观察 token，响应和流释放；不承诺远端工作撤销 |
| 客户端保持连接但应用超时 | 关联 token 触发，日志按超时分类；响应符合现有处理契约 |
| 流式返回或 CPU 长循环中取消 | 停止继续生成后续批次，释放资源；不重写已开始的响应 |
| 并发分支或重试期间取消 | 所有已启动任务得到观察并收尾，不继续重试 |
| 写入提交边界取消 | 检查数据库最终状态和幂等重试，不将取消等同于回滚 |
| 接收后台任务后请求结束 | 任务独立执行，拥有自己的 scope，仍响应宿主停止和任务时限 |
| HTTP 与 Hprose 共用 Service | HTTP token 传递完整；RPC 签名兼容且没有意外远程暴露或虚构取消能力 |

这些是验收场景，不是已执行的测试结果；实际验证需要目标项目及其数据库、外部服务或可观察的替身。
