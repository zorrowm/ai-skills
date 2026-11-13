# Template Architecture Contract

## Source of Truth

必须以 `D:/个人/ZorrowmGithub/vue-widget-quasar-clivite-template前端开发模板` 的实际 `src` 目录结构和用途组织前端代码。目录名、大小写、布局分组与聚合入口沿用模板；先核验目标项目对应实现。模板不可访问时，使用已有项目和本表，并明确未完成模板比对，不声称已核验。

本表按 2026-11-13 的实际目录核对；模板后续变化时重新核验，不能只依赖可能过时的 README 或此快照。新增业务放入对应现有目录及其子目录，不自建一套平行的 src 顶层架构。任务确实需要新顶层目录时先说明职责与现有目录为何不适用，获得明确需求依据再调整。

## src Responsibility Map

| 模板位置 | 用途与放置规则 |
| --- | --- |
| `src/App.vue` | 应用根组件和统一 Widget 关闭等全局装配；不堆业务功能。入口由 Quasar CLI 管理，不凭空新建 main.ts。 |
| `src/actions/` | 全局动作和场景操作；地球相关动作放 `earth/`，经 index.ts 导出。不用作 API 透传层。 |
| `src/api/` | 代码生成的后端 HTTP 接口；优先直接调用 `*.ts` 已导出的方法。APIDemo 为示例；契约变化才重新生成。 |
| `src/assets/` | 需经构建处理的图片、字体等静态资源。 |
| `src/boot/` | Quasar 启动初始化：initXframe.ts、directives.ts、devOutput.ts 等；延续原初始化时序。 |
| `src/components/` | 跨业务复用的公共 Vue 组件，如表单、菜单、ModalContainer、Quasar 封装；单一 Widget 的私有组件留在其目录。 |
| `src/composables/` | 可跨业务复用的组合函数；业务私有 composable 与 Widget 放在一起。 |
| `src/css/` | Quasar 变量、主题及应用业务样式；新增全局业务样式放这里，Widget 私有样式优先 scoped。 |
| `src/database/` | 本地数据库及 Dexie 封装，如 CommonDB；不是后端 API 调用层。 |
| `src/directives/` | 自定义指令及入口导出；通过既有 boot 流程注册。 |
| `src/enums/` | 公共枚举，如断点、菜单、尺寸。 |
| `src/events/` | 全局事件包装；领域事件常量放 `modules/*.ts`，使用既有 EmitMsg / OnEventHandler / OffEventHandler。 |
| `src/examples/` | 独立功能示例和演示；生产业务不以示例目录为落点。 |
| `src/layouts/` | 按布局分组的路由外壳及 LayoutContainer，如 adefault、back、bigScreen、main、portal、product、sideBar。 |
| `src/models/` | 多模块共享的接口、类型和模型，经 index.ts 导出；私有业务类型留在业务目录。 |
| `src/netAPI/` | 模板已有的第三方网络服务接入，如 IP、定位、天气；不把 src/api 的后端方法搬入这里再次封装。 |
| `src/pages/` | 按布局分组的路由页面与 Widget 编排；保留实际大小写，如 pages/aDefault 与 layouts/adefault。 |
| `src/permission/` | 路由、Widget、菜单权限过滤与 token 检查；复用既有授权链。 |
| `src/plugin/` | 混合 App 的通用、定位、导航、字典等插件桥接。 |
| `src/router/` | 与布局对应的路由分组、modules 聚合、守卫与主入口；页面用动态导入。 |
| `src/service/` | 生成的 Hprose/RPC 服务；保留原生成与调用流程，不用作 HTTP API 的第二层包装。 |
| `src/settings/` | Widget、Widget 菜单、Modal、上下文菜单、API 示例等注册和功能点/项目信息配置；不代替外部运行时配置。 |
| `src/stores/` | Pinia 状态；模块放 `modules/`，由 index.ts 导出，负责共享状态和业务 action。 |
| `src/utils/` | 可跨业务复用的工具，不依赖具体业务 Widget，不集中堆放业务逻辑或 API 透传函数。 |
| `src/widgets/` | 按业务域或布局组织的独立业务 Widget、GIS 容器和工具；组件、私有逻辑、类型、样式在本业务内聚。 |
| `src/workers-default/` | 实际 WebWorker 服务目录：`*.service.ts`、服务注册和线程组；`workers/` 是它的子目录，不是 src 顶层目录。 |

注册仍使用 `src/settings/widgetSetting/*.ts`、`widgetMenuSetting/*.ts`、`modalSetting/*.ts` 的既有平铺聚合。不要凭文档示例另造 modules 子目录；先核对 index.ts 的 glob。

## Cohesive Widgets and Communication

每个业务 Widget 独立承担完整业务能力，将只属于它的子组件、类型、组合逻辑和样式放在 `src/widgets/<现有业务分组>/<业务>/` 内。只有确实跨业务复用的内容才提升到公共目录。

不同业务 Widget 通过事件、全局变量和 Store 通信或共享数据，按职责选择，不要求每次同时使用三者：

| 场景 | 通道 | 契约与生命周期 |
| --- | --- | --- |
| 通知、命令、选中变化、刷新请求 | `@/events` 事件 | 常量集中在 events/modules；定义 payload 类型、业务 ID/布局 ID，避免同事件多实例串扰；具名处理函数注册并在卸载时对称解绑。 |
| 地图/引擎等共享实例、应用级能力与运行时配置 | xframelib `Global` 等既有全局变量入口 | 沿用已定义字段和类型；新增共享字段声明类型、唯一写入者和释放责任。等初始化事件后使用，拥有者释放时清除自己发布的引用，消费者不销毁他人的共享实例。 |
| 响应式共享业务数据、跨 Widget/路由状态 | Pinia `src/stores/modules/` | 按业务域设计 state/getter/action，定义更新及重置边界；由 action 维护共享状态。事件用于通知，Store 用于保存可查询的状态。 |

不同业务 Widget 不直接 import 对方的 `.vue`、私有 composable 或内部状态，也不通过组件实例/DOM 查找读写另一个 Widget 的业务状态。框架的 LayoutManager 组件查找与 changeVisible 仅用于调度显示生命周期；业务数据交换走上述契约。父 Widget 内部私有子组件仍可正常使用 props/emits。

例如“列表 Widget 选中记录，详情 Widget 展示”：列表更新对应 Store 的 selectedId，或发送携带 recordId 的领域事件；详情订阅该状态/事件并直接调用已生成 API。两者分别注册、加载和卸载；其中一个未加载不应导致另一个崩溃。需要晚加载后恢复选中记录时以 Store 保存当前选择，避免只靠一次事件。

Store action 可以承载有意义的状态更新、缓存或业务编排，并直接调用生成 API；仅把同名方法/参数/返回值转发一次的 action、service、repository 或 composable 不构成必要业务层，不新增。

## SysConfig and Protected Template Files

- 外部运行时配置必须完整套用模板 `public/SysConfig.js`，通过原有加载流程进入 `Global.Config`。新增服务地址、开关、地图参数等在该文件既有结构中扩展，或增加清晰的业务命名空间。
- 保留所有已有顶层项、嵌套项、备用项及原有初始化行为；不得因“本次未用到”自动删除、精简或重新生成一个最小对象。环境值只按任务需要定点修改，不批量改写其他值。
- 不改用另一个 config.js、硬编码常量、Store 或 .env 来替代 SysConfig 外部配置。构建期 VITE_* 参数仍用于构建期用途。
- 使用既有 Global.Config 类型机制；业务需要补充类型时按项目声明方式补充，不假定 models/IConfig.ts 已声明全部运行时配置。
- `public/css/**` 与根 `index.html` 必须直接套用模板原文件并保持不变，包括文件名、内容、资源引用和加载顺序。不得改写、格式化、删减或往 public/css 新增业务样式。
- 新业务样式放 src/css 或 Widget 的 scoped 样式。按现有 Quasar/组件样式机制加载，不为接入业务而修改 index.html。
- 不把模板配置中的真实地址、密钥或凭据复制进技能文档、夹具或日志。

## Read-only Verification

从技能目录运行，只读检查项目和模板，不执行 SysConfig.js、不发网络请求、不修改文件：

```powershell
node scripts/check-template-contract.mjs --template "D:/个人/ZorrowmGithub/vue-widget-quasar-clivite-template前端开发模板" --project "<目标前端项目绝对路径>"
```

检查使用模板已有的 TypeScript 包解析 SysConfig 对象。缺依赖、配置语法无法静态识别时报告无法检查，不自动安装依赖或执行配置。退出码：0 通过、1 约束不符、2 输入/解析/依赖导致无法检查。

确定性范围：src 一级目录对齐；index.html 字节相同；public/css 文件集合及字节相同；SysConfig 对象声明中的既有键及嵌套键保留，允许扩展和按需修改值。拒绝 spread、动态键和重复键等无法可靠判断的对象结构。此检查不证明运行时值正确、后续动态赋值安全、Widget 解耦或 API 调用方式正确。

交付还需人工核对：文件职责；Widget 内聚与三类通信契约；API 直接调用与返回模式；SysConfig 的备用注释项、初始化语句和加载时序；事件解绑和资源归属。脚本静态通过不能代替这些检查或真实运行验证。
