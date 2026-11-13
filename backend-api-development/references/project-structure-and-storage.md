# NET10 目录、配置、数据库与启动边界

## 基准与适用范围

基准目录：`D:/个人/ZorrowmGithub/BackAPIServiceTemplate后端服务模板/NET10`。先读取当前项目约束和真实源码，再按下表延续模板组织和使用方式；不另建一套与现有 Controller → Service → SqlSugar 平行的架构。项目已有子目录时在相应职责下继续细分，不为一个接口拆出 Repository、Infrastructure、Domain 等新工程。确需改变架构时，必须有用户明确的架构要求。

路径不可读时，采用本文已核对的职责映射，结合目标项目可见源码实施并说明未核对项；不得假称查看过模板或推断扩展会自动扫描所有配置文件。仅补注释时不触发配置迁移、数据库初始化或启动改造。

## 目录职责与文件落点

| 位置 | 既有用途 | 新增代码的落点与边界 |
| --- | --- | --- |
| `Controllers/` | HTTP API，现有路由 `api/[controller]/[Action]` | 参数绑定、传输层校验、调用 Service、响应转换；保持路由和响应契约 |
| `Services/` | 业务服务，现有 `[Service]` / `[Hprose]`，方法内创建 scope 取得 SqlSugar | 业务规则、数据库读写、事务、双通道共用实现；沿用 Services 扫描注册 |
| `Models/` | SqlSugar 实体及业务数据模型 | 复用现有命名空间和实体标记；新增 DTO 按需放 `Models/Requests`、`Models/Responses` 等子目录，避免额外平行根目录 |
| `Configs/` | `sqlsugar.json`、`hprose.json`、`ipRateLimit.json` 等外部配置 | 配置值和新增可调项优先放此处，按功能拆分文件；确认加载、覆盖和发布复制 |
| `Configurations/` | `SysConfig`、`JwtConfig`、`RedisConfig` 等强类型配置类 | 保留类型、中文字段说明和绑定契约；可调值优先外置到 Configs，不将配置类源码直接搬成 JSON |
| `Extensions/` | Swagger、Polly、静态文件等扩展 | 按需新增 DI 注册、配置加载和应用管道扩展；优先复用已有方法 |
| `Filters/` | Action 日志、异常处理器 / 过滤器 | 按已注册机制扩展横切处理，文件存在不代表已经启用 |
| `Attributes/` | 日志等特性 | 放标记元数据，不承载业务或数据库实现 |
| `Base/` | 基础响应与分页类型 | 仅复用实际调用的类型，不自动套用 JsonView 或替换分页结构 |
| `Utils/` | 通用工具、实际使用的 PageList、DbFirstToModel | 放可复用辅助逻辑，业务查询仍归 Service；不要混用 Base 与 Utils 同名类型 |
| `Properties/` | `launchSettings.json` | 本地启动配置；部署配置遵循既有发布机制 |
| 项目根目录 | `Program.cs`、`GlobalUsings.cs`、`FlagKeys.cs`、appsettings、项目文件、database.db | 启动组合、全局引用、已有常量与默认配置入口；不堆入业务实现，不新增第二套入口 |
| `bin/`、`obj/`、`.vs/` | 构建及 IDE 产物 | 不放需要维护的源码、配置或数据库模板 |

`Base/PageList.cs` 与 `Utils/PageList.cs`、根目录与 Utils 内的 FlagKeys 文件均按真实引用判断，不能因名称相同而合并或删除。新增文件使用目标项目真实命名空间，避免复制模板遗留的其他项目命名空间。

## 配置值优先放 Configs

1. 新增连接配置、业务开关、超时、外部服务地址等可调值优先写入 `Configs/<功能>.json`；配套类型继续位于 `Configurations/`。复用现有 JSON 节名、绑定方式与 `Global.GetValue<T>()` 等实际消费方式。
2. 先核对 `builder.AddSysConfig()` 及相关扩展真实加载了哪些文件，是否支持新文件和预期的重载；仅把文件放到 Configs 不算生效。能复用加载链就不增加 Program.cs 调用；确需加载新文件时优先在 Extensions 内扩展，再在原有位置作最少调用。
3. appsettings、环境专用配置、环境变量及命令行的覆盖顺序以项目实际 provider 顺序为准；新增 JSON provider 可能覆盖环境变量。调整前后验证最终生效值，保留既有环境覆盖能力，不把密钥写入示例或空库。
4. 不批量搬动 Configurations 中的类，也不机械迁移全部 appsettings。迁移本次涉及的可调值时，同步读取路径、绑定、发布复制和文档，避免两处可编辑副本导致漂移；兼容期确需双读时明确优先级及移除条件。
5. 先核对 csproj / SDK 是否已将相关文件复制到输出和发布目录，必要时使用适当的 `Update` / `Include` 与复制元数据；避免重复项。至少验证输出配置能加载、关键配置绑定符合预期。

## 数据库必须使用 SqlSugar，默认优先 SQLite

- 应用数据库访问统一通过 SqlSugar。沿用 `builder.Services.AddSqlSugarClient()`、`ISqlSugarClient`、实体映射和方法内 scope 生命周期；不以 EF Core、Dapper 或裸 ADO.NET 替换或新增平行数据访问实现。已有事务、异步、取消能力依当前 SqlSugar 版本核对，不猜测重载。
- 新项目或未明确指定数据库时，默认优先 SQLite；用户明确指定其他数据库或存量项目已有数据库时保持该选择，仍通过 SqlSugar 访问。不得为满足默认值而自动迁移或清空现有数据库。
- NET10 当前配置入口是 `Configs/sqlsugar.json` 的 `SqlSugarOptions.SingleDB`；当前模板 `DBType: 2` 对应 SQLite。示意结构如下，实际字段和连接串语法仍以目标版本及驱动为准：

  ```json
  {
    "SqlSugarOptions": {
      "SingleDB": {
        "DBType": 2,
        "ConnectionString": "Data Source=database.db"
      }
    }
  }
  ```

- 模板现有连接指向 `d:/database.db`，不能将机器专属绝对路径直接带入新项目。示例相对路径只有在工作目录已固定并验证时才可靠；部署时核对驱动的实际解析基准，必要时通过配置加载扩展以 `ContentRootPath` 或已配置的数据目录生成绝对路径，保证实际数据库位置与预期一致。
- 运行库所在目录必须可写；不放入 `Files/` 等已暴露静态文件目录。使用项目已有并发和事务策略，避免每次请求新建独立数据库或共享已释放的 client。

## 保留独立的 SQLite 空库模板

本技能附带 [assets/database.empty.db](../assets/database.empty.db)，是有效 SQLite 文件，无用户表、视图、索引、触发器及业务数据；它不是 NET10 现有 database.db 的复制品。模板原有数据库未经业务审查不能当作空库使用。

交付新项目或数据库初始化能力时：

1. 在项目中保留独立、可版本管理的空库文件，默认可放 `Configs/DatabaseTemplates/database.empty.db`；运行库沿用项目既有位置，未指定时可使用项目根目录 `database.db`。Configs 的空库子目录仅作为资产，不应被配置加载器当 JSON 读取。
2. 空模板与运行库使用不同文件路径；按需配置模板的构建/发布复制，确保被 `.gitignore` 的通配规则没有漏掉模板。运行时数据和 `-wal`、`-shm`、`-journal` 文件不作为空模板分发。
3. 初始化时先确保运行目录存在；只在运行库不存在时以独占创建方式复制空模板，不能只靠先判断后覆盖复制。多个实例同时初始化时，后到实例复用已创建文件；异常导致部分文件时停止并报告，不能把任意存在文件当健康数据库。
4. 已有运行库不覆盖、不删除、不以模板重置；需要更改业务表结构时沿用项目已约定的 SqlSugar 初始化或升级流程。初始化副本后再执行经需求确认的建表或迁移，不在空模板里混入示例账号或业务数据。
5. 只读执行 `PRAGMA integrity_check`，预期为 `ok`；检查 `sqlite_master` 无用户对象。不要把零字节占位文件宣称为已验证的 SQLite 空库。
6. 在临时副本验证可打开、按需建表和读写，并再次确认原模板未变；通过 SqlSugar 验证实际项目连接和 CRUD。保留模板，运行测试不直接操作模板；无法完成项目级验证时明确标记未验证。

## Program.cs 仅作必要的扩展式修改

当前模板启动链包含 `AddSysConfig()`、`Global.GetValue<SysConfig>()`、`AddSqlSugarClient()`、跨域、限流、条件 Polly、模型扫描、Hprose 扫描、Controllers、MCP 和 Swagger；构建后启用跨域、条件认证、Swagger、静态文件、Hprose、限流、授权和路由。以当前文件为准，不凭参考重建启动代码。

- 新增普通 Controller / Model / Service 时先确认已有自动扫描与注册是否覆盖；覆盖则无需改 Program.cs。保留 `AddTransientModels(assembly, "Models")`、`AddHproseServices(assembly, "Services")` 等既有用法。
- 确需新增能力时，优先复用 Extensions 或已有配置入口；将实现放在职责目录，在 Program.cs 中仅追加必要的调用、绑定或注册。仅为单一调用也不强制引入多层封装。
- DI / 配置注册在 `builder.Build()` 之前，应用中间件在其后；沿用跨域、认证、授权和请求处理的依赖顺序。只有修复已确认的问题或满足新能力所必需时才局部调整，并说明依据。
- 不重复注册 SqlSugar、Swagger、CORS、Hprose 等已有能力，不删除现有 MCP、鉴权、限流或配置开关；只有业务需求明确涉及它们时才修改相应配置。
- 审阅实际 diff，逐处解释修改为何必要；避免整文件格式化、重排 using、替换整个 Program.cs 或顺带升级依赖。启动及关键 HTTP / Hprose 入口验证覆盖本次改动，记录无法执行的检查。
