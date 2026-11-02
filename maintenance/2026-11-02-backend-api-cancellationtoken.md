# backend-api-development 取消规则维护记录

- 日期：2026-11-02。
- 目标：根据用户提供的 C# Corner 文章，完善请求取消、超时与后台任务规则；修改仓库中的技能，不执行全局安装或发布。
- 来源：https://www.c-sharpcorner.com/article/how-to-use-cancellationtoken-in-asp-net-core-without-leaving-work-running
- 缺口：原规则仅要求解释 CancellationToken 参数，没有约束传播、异常处理及任务生命周期，可能出现接口接收 token 而实际工作继续的实现。
- 根因层级：实现指导 / 参考资料缺失，不涉及触发范围重构或新增运行依赖。
- 变更：SKILL.md 增加开发前检查、简要规则和完成检查；新增 references/cancellation-and-timeouts.md，提供原理、适配边界、关联超时示例与九类验收场景；同步 agents/openai.yaml。
- 预期行为：按实际框架能力传递取消信号；区分超时与请求中止；不将取消视作回滚；后台任务独立管理生命周期，保留 Hprose 兼容性。
- 复杂度：SKILL.md 从 140 行增至 152 行，详细指导单独放入 97 行参考文件；不增加脚本或依赖。
- 验证：独立候选、原件备份、原件 / 候选 SHA-256 防漂移检查、写后逐字节指纹检查均通过；检查 UTF-8、相对链接、代码围栏、技能名称、入口长度和示例 XML 标签。
- 回归契约：参考文件的九类场景表记录预期行为与应观察的证据。未执行真实项目回归，不将文字覆盖检查计作行为测试通过。
- 能力限制：本机未发现 skill-engineering CLI，使用宿主原生维护流程；未运行 CLI Doctor、正式效果评测或 C# 构建。本次无可构建后端项目，代码片段明确依赖宿主已有的 GenerateCoreAsync。
- 恢复资料：原件、独立候选、文件指纹计划、差异及验证结果保存在 `C:\Users\zorro\AppData\Local\Temp\backend-api-cancellationtoken-20261102`。临时目录可能被系统清理，长期恢复使用仓库版本管理。
- 撤销：先核对目标文件仍匹配该目录 plan.json 的 candidate_sha256，再从 backup 恢复原 SKILL.md 和 agents/openai.yaml，仅移除本次新增的 references/cancellation-and-timeouts.md；文件已发生后续变更时按差异撤销，不覆盖后续工作。其他原有文件保持不变。
