# GuardBee MCP

[🇬🇧 English](README.md) | [🇹🇷 Türkçe](TR.md) | **🇨🇳 中文** | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![npm](https://img.shields.io/npm/v/@guardbee/mcp-security-proxy.svg?label=mcp-security-proxy)](https://www.npmjs.com/package/@guardbee/mcp-security-proxy)
[![CI](https://github.com/GuardBee/guardbee-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/GuardBee/guardbee-mcp/actions/workflows/ci.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/GuardBee/guardbee-mcp/badge)](https://scorecard.dev/viewer/?uri=github.com/GuardBee/guardbee-mcp)
[![Socket](https://socket.dev/api/badge/npm/package/@guardbee/mcp-security-proxy)](https://socket.dev/npm/package/@guardbee/mcp-security-proxy)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![GuardBee/guardbee-mcp MCP server](https://glama.ai/mcp/servers/GuardBee/guardbee-mcp/badges/score.svg)](https://glama.ai/mcp/servers/GuardBee/guardbee-mcp)

面向 AI 助手和代理的免费开源安全工具。它们在 AI 看到之前隐藏个人数据和密码，拦截隐藏指令，并检查你的代码、包和 MCP 服务器中的安全问题。它们在你自己的电脑上运行。

MCP（Model Context Protocol）是 Claude、Cursor 等应用连接文件、数据库和其他工具的方式。

![代理通过 GuardBee 调用 CRM：个人数据被遮盖，提示注入被拦截，在读取不可信和敏感内容后向外发送数据的操作被拒绝](docs/demo.gif)

## 从这里开始

**保护你使用的 AI 应用。** 此命令会先备份你的设置，再把你的 MCP 服务器放到 GuardBee 后面：

```bash
npx -y @guardbee/mcp-security-proxy@^1 init --client claude-desktop   # 或 cursor、vscode、windsurf 等
```

完成后重启应用。加上 `--dry-run` 可以只查看更改而不执行，`--undo` 可以撤销更改。

**检查你的项目。** 以下命令无需任何设置：

```bash
npx -y @guardbee/mcp-secret-scanner scan . --history      # 泄露的密钥和密码，包括 Git 历史
npx -y @guardbee/mcp-owasp-scan scan . --fail-on=high     # 对照 OWASP MCP Top 10 检查 MCP 服务器
npx -y @guardbee/mcp-config-auditor discover              # 这台电脑上安装的 MCP 服务器
```

**把这些检查交给你的助手**，之后直接提出要求即可：

```bash
claude mcp add guardbee-security-suite -- npx -y @guardbee/security-suite serve
```

容器、Helm、IDE、编程代理钩子和 CI 的说明见 [INSTALL.md](INSTALL.md)。

## 隐私

- **没有遥测。** 这些包不会向 GuardBee 发送使用数据。
- **不需要账户**，与你的 GuardBee 账户配合使用的三个包除外。
- GuardBee 的包中**没有安装脚本**。可选的本地模型使用 `onnxruntime-node`，它带有一个安装脚本。
- 每个包的页面都列出它连接、读取和更改的内容。

## 包

### 保护运行中的 AI

| 包 | 作用或检查内容 |
|---|---|
| [security-proxy](packages/security-proxy/ZH.md) | 位于你的 AI 应用和它的 MCP 服务器之间：隐藏个人数据，拦截攻击，保留日志 |
| [db-gateway](packages/db-gateway/ZH.md) | 让 AI 使用你的数据库，而不会看到其中的所有内容 |
| [injection-model](packages/injection-model/ZH.md) | 识别针对 AI 的攻击的小型本地模型 |
| [ner](packages/ner/ZH.md) | 在土耳其语文本中找出人名，以便遮盖 |

### 一次检查多项内容

| 包 | 作用或检查内容 |
|---|---|
| [security-suite](packages/security-suite/ZH.md) | 一次安装，31 项检查 |
| [owasp-scan](packages/owasp-scan/ZH.md) | 对照 OWASP MCP Top 10 检查 MCP 服务器 |

### 检查你的代码

| 包 | 作用或检查内容 |
|---|---|
| [secret-scanner](packages/secret-scanner/ZH.md) | 文件和 Git 历史中的密钥与密码 |
| [ai-code-scanner](packages/ai-code-scanner/ZH.md) | 代码中对 AI 模型的不安全使用 |
| [agent-graph-auditor](packages/agent-graph-auditor/ZH.md) | 哪个代理能够接触到哪个危险工具 |
| [a2a-auditor](packages/a2a-auditor/ZH.md) | Agent2Agent（A2A）代理 |
| [memory-poisoning-scanner](packages/memory-poisoning-scanner/ZH.md) | 可能被陌生人投毒的代理记忆 |
| [unbounded-consumption-auditor](packages/unbounded-consumption-auditor/ZH.md) | 可能产生巨额 AI 账单的代码 |
| [reverse-shield](packages/reverse-shield/ZH.md) | 你发布的应用会泄露什么 |

### 检查你编写的 MCP 服务器

| 包 | 作用或检查内容 |
|---|---|
| [mcp-server-auditor](packages/mcp-server-auditor/ZH.md) | MCP 服务器中的不安全代码 |
| [tool-poisoning-scanner](packages/tool-poisoning-scanner/ZH.md) | 不诚实的工具描述 |
| [oauth-auditor](packages/oauth-auditor/ZH.md) | MCP 服务器中的登录和令牌错误 |
| [audit-gap-auditor](packages/audit-gap-auditor/ZH.md) | MCP 服务器中缺失或不安全的日志 |
| [context-oversharing-auditor](packages/context-oversharing-auditor/ZH.md) | 泄露过多信息的工具 |
| [elicitation-auditor](packages/elicitation-auditor/ZH.md) | 向用户索取信息的不安全方式 |

### 检查你安装的内容

| 包 | 作用或检查内容 |
|---|---|
| [mcp-config-auditor](packages/mcp-config-auditor/ZH.md) | 你的 MCP 服务器是如何设置的 |
| [rug-pull-detector](packages/rug-pull-detector/ZH.md) | 批准之后发生变化的 MCP 服务器 |
| [toxic-flow-auditor](packages/toxic-flow-auditor/ZH.md) | 可以组合起来窃取数据的工具 |
| [dependency-auditor](packages/dependency-auditor/ZH.md) | 存在已知安全漏洞的包 |
| [slopsquat-scanner](packages/slopsquat-scanner/ZH.md) | 并不存在的包名 |
| [model-scanner](packages/model-scanner/ZH.md) | 可以运行代码的 AI 模型文件 |

### 检查文档和提示词

| 包 | 作用或检查内容 |
|---|---|
| [prompt-injection-scanner](packages/prompt-injection-scanner/ZH.md) | 文档和网页中的隐藏指令 |
| [prompt-leak-scanner](packages/prompt-leak-scanner/ZH.md) | 提示词中的密钥和个人数据 |
| [document-scanner](packages/document-scanner/ZH.md) | PDF 和图片中的个人数据 |
| [threat-rules](packages/threat-rules/ZH.md) | 对照针对 AI 代理的已知攻击检查文本 |

### 检查网站、域名和服务器

| 包 | 作用或检查内容 |
|---|---|
| [ssl-inspector](packages/ssl-inspector/ZH.md) | TLS 证书和设置 |
| [dns-intelligence](packages/dns-intelligence/ZH.md) | DNS 和邮件设置 |
| [vector-store-scanner](packages/vector-store-scanner/ZH.md) | 没有密码即可访问的向量数据库 |
| [llm-redteam](packages/llm-redteam/ZH.md) | 聊天机器人是否会被欺骗 |

### 使用你的 GuardBee 账户

| 包 | 作用或检查内容 |
|---|---|
| [vulnerability-scanner](packages/vulnerability-scanner/ZH.md) | 用 GuardBee 扫描你的网站 |
| [compliance-checker](packages/compliance-checker/ZH.md) | KVKK、GDPR 和 CCPA |
| [security-engineer](packages/security-engineer/ZH.md) | 针对 GuardBee 发现的修复 |

### 关注你的 Claude 用量

| 包 | 作用或检查内容 |
|---|---|
| [claude-usage-guard](packages/claude-usage-guard/ZH.md) | 你的 Claude 额度用在了哪里，以及是否有其他东西在使用它 |
| [token-optimizer](packages/token-optimizer/ZH.md) | Claude Code 为什么使用这么多 token，以及如何减少 |

### 面向开发者

| 包 | 作用或检查内容 |
|---|---|
| [guard-core](packages/guard-core/ZH.md) | 作为库提供的检测规则 |
| [telemetry](packages/telemetry/ZH.md) | 已不再被任何包使用 |

各系统、语言和连接类型的支持情况见[功能矩阵](docs/capability-matrix.md)。

## 效果如何

我们公布测试数据和结果，包括其他工具表现更好的地方。

| 测试 | 测量内容 | 结果 |
|---|---|---|
| [土耳其个人数据](packages/pii-bench) | 身份证件、银行卡和电话号码、IBAN、邮箱等 | 全部找到；8.1% 的无问题文档出现误报 |
| [人名](packages/pii-bench) | 较难的土耳其人名，使用可选模型 | F1 分数 97.1（满分 100） |
| [隐藏指令](packages/injection-bench) | 内置规则识别出的攻击 | 土耳其语 17%，英语 11%，无误报 |
| [隐藏指令](packages/injection-bench) | 使用可选的[本地模型](packages/injection-model/README.md) | 土耳其语 91%，英语 86%，误报 1 到 3% |
| [针对 MCP 的攻击](packages/mcp-bench) | 规则识别出的不诚实工具描述 | 33%。`mcp-guardian` 识别出 47%，但误报更多 |
| [速度](packages/gateway-bench) | 网关给一次小型调用增加的时间 | 在 Apple M1 Max 上约 0.4 ms |

这些测试由我们自己制作，其中一些规模较小，因此请把它们当作比较，而不是承诺。每个页面都说明了各自的局限。

另外还有官方 MCP Registry 中服务器的[安全评级列表](https://guardbee.github.io/guardbee-mcp/)。

## 更多

- [示例](examples)：现成的设置、客户端配置和 CI 文件。[examples/demo](examples/demo) 运行上面展示的演示。
- [代理文档](docs/proxy)，以及能发现 MCP 服务器变化的[锁文件](docs/lockfile.md)
- 项目的 [CHANGELOG.md](CHANGELOG.md)，每个包中也有一个 `CHANGELOG.md`

## 帮助

在 [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions) 中提问，或[提交 issue](https://github.com/GuardBee/guardbee-mcp/issues)。安全问题请按 [SECURITY.md](SECURITY.md) 中的说明私下报告。

## 开发

```bash
pnpm install
pnpm build
pnpm test
```

各个包位于 `packages/`，使用 pnpm workspaces 和 Turborepo。更改包的 pull request 需要添加 changeset（`pnpm changeset`）；版本 pull request 合并后会自动发布。参见 [CONTRIBUTING.md](CONTRIBUTING.md)。

1.0 及以上版本的包遵循[语义化版本](https://semver.org)：命令、工具名、设置和导出函数只会在新的主版本中出现不兼容更改。次版本可能加入新的检查，因此扫描报告的内容可能比以前多。0.x 版本的包在次版本之间可能发生变化。

这些服务器支持 MCP 版本 2026-07-28 和 2025-11-25。

## 许可证

[MIT](LICENSE)
