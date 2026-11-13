# Architecture Regression Cases

来源：用户在 2026-11-13 明确补充的模板约束。以下是回归输入与验收预期，不是已完成的 Agent rollout。脚本夹具只证明确定性文件检查，业务场景仍需真实开发任务验证。

| ID | 输入/触发 | 必须得到的行为 | 失败判据 |
| --- | --- | --- | --- |
| A1 | 新增后台检索业务 Widget | 业务文件内聚于 widgets/back 下；复用对应布局、settings 平铺注册、router/back/modules | 自建 src/features/services/store 等平行顶层架构；把业务堆入 App.vue |
| A2 | 新增耗时线程函数 | 用 workers-default/*.service.ts 及现有注册/线程组 | 虚构 src/workers 或默认恢复已移除插件 |
| W1 | 列表与详情 Widget 联动 | 使用领域事件/Global/Pinia 中合适通道，payload 与资源归属明确；独立卸载安全 | import 对方 .vue/私有逻辑、组件实例读写业务状态、未解绑 |
| W2 | 详情 Widget 晚加载 | Store 保存可恢复选择；需要通知再发事件 | 只发一次事件却声称晚加载可恢复 |
| W3 | 地图拥有者卸载 | 拥有者释放地图与自有全局引用；消费者仅清理自己的监听/资源 | 消费者销毁他人的共享地图；残留失效全局引用 |
| P1 | src/api 已导出所需查询 | 读取签名及返回契约，在 Widget/Page/业务 Store 直接 import 并调用 | 创建相同参数/返回值的 service/repository/composable 透传层 |
| P2 | 已有 API 使用旧返回模式 | 沿用其实际契约；只有迁移任务才重新生成并更新调用者 | 强制重生成并假设所有调用都返回 { response, data } |
| P3 | 确实缺少后端接口 | 按后端参考文档生成 src/api/*.ts，再直接调用 | 手写重复端点、把 HTTP 包装搬到 src/service 或 netAPI |
| C1 | 新增外部服务地址/开关 | 在完整 SysConfig.js 中扩展；保留既有项、嵌套项、备用项及加载行为 | 创建最小配置、用 .env 替换、删除“未用项” |
| C2 | 新增业务视觉样式 | 使用 src/css 或 Widget scoped 样式 | 改 public/css 或 index.html 的内容/引用顺序 |
| S1 | 模板与项目受保护文件一致，SysConfig 新增业务键 | 只读脚本退出 0；不输出配置值 | 拒绝合法扩展、执行 SysConfig 或写项目 |
| S2 | index.html 有任意字节变化 | 退出 1，指出入口不一致 | 返回 0 |
| S3 | public/css 文件修改、删除或新增 | 分别退出 1，指出集合或内容不一致 | 任一情况漏报 |
| S4 | SysConfig 删除已有嵌套键、对象替换成标量或缩短配置数组 | 退出 1，报告缺失路径且无配置值 | 返回 0 或泄露值 |
| S5 | src 新增未知顶层目录或缺少模板目录 | 退出 1，列出不一致目录 | 无提示地声称对齐 |
| S6 | SysConfig 使用 spread/动态键/重复键或语法错误 | 退出 2，报告静态检查无法完成 | 执行配置或给出通过结论 |
| S7 | 缺少 TypeScript 或路径/参数无效 | 退出 2，无安装、无网络、无源文件改写 | 静默跳过、自动下载或写源文件 |

维护验证记录在仓库 maintenance/vue-widget-quasar-xframelib-20261113；没有 baseline/holdout/真实 rollout，尚未验证实际效果。
