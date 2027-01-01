# @guardbee/mcp-security-proxy

[🇬🇧 English](README.md) | [🇹🇷 Türkçe](TR.md) | **🇨🇳 中文** | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-security-proxy.svg)](https://www.npmjs.com/package/@guardbee/mcp-security-proxy)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-security-proxy.svg)](https://www.npmjs.com/package/@guardbee/mcp-security-proxy)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-proxy/LICENSE)

位于你的 AI 应用和它的 MCP 服务器之间，检查经过的一切。它在 AI 看到之前隐藏个人数据和密码，拦截隐藏指令，阻止你的数据被发送出去，并记录每一次调用。你的 MCP 服务器保持不变。

```
AI 应用  ──►  GuardBee  ──►  你的 MCP 服务器
                 │
                 ├─ 隐藏个人数据和密码
                 ├─ 拦截隐藏指令
                 ├─ 阻止数据被发送出去
                 ├─ 在有风险的操作前询问你
                 └─ 保留日志
```

## 安装

用一条命令把你已在使用的 MCP 服务器放到 GuardBee 后面：

```bash
npx -y @guardbee/mcp-security-proxy@^1 init --client claude-desktop --dry-run   # 只显示更改
npx -y @guardbee/mcp-security-proxy@^1 init --client claude-desktop             # 执行更改
```

其他应用请使用 `cursor`、`claude-code`、`vscode`、`windsurf`、`gemini-cli`、`copilot-cli`、`kiro`、`amazon-q`、`lm-studio`、`cline` 或 `roo-code`；其他配置文件请使用 `--file ./mcp.json`。该命令会备份你的配置，把 GuardBee 设置写入 `~/.guardbee/guardbee-proxy.yaml`，并把访问令牌移到那里。完成后请重启应用。

要恢复原状，用 `--undo` 运行同一条命令。你的服务器会回到应用的配置中，此后你在那里做的更改都会保留：

```bash
npx -y @guardbee/mcp-security-proxy@^1 init --undo --client claude-desktop
```

<details>
<summary><b>只保护一个服务器</b></summary>

把 GuardBee 放在服务器自身命令的前面。`--` 之后的所有内容就是那条命令：

```json
{
  "mcpServers": {
    "files": {
      "command": "npx",
      "args": [
        "-y", "@guardbee/mcp-security-proxy",
        "--", "npx", "-y", "@modelcontextprotocol/server-filesystem", "/path/to/folder"
      ]
    }
  }
}
```

在此模式下，向外发送数据的尝试只会被报告，不会被拦截，而且日志会包含调用的内容。

</details>

[INSTALL.md](https://github.com/GuardBee/guardbee-mcp/blob/main/INSTALL.md) 中还有容器镜像、Helm chart 和其他安装方式。需要 Node.js 22.9 或更高版本。

## 试一试

让你的助手读取一个包含以下文字的文件：

```
客户: TC 10000000146, ayse@example.com
```

AI 收到的内容：

```
客户: TC [TC-KİMLİK], ***@[EMAIL]
```

## 访问与隐私

| | |
|---|---|
| **连接到** | 你设置中的 MCP 服务器。默认还会向 `registry.npmjs.org` 和 Sigstore 查询它启动的包是否已签名（`provenance.mode: off` 可关闭）。模型、日志系统和控制台只有在你添加后才会连接。 |
| **读取** | 经过它的每个请求和响应，以及它自己的设置。 |
| **更改** | `init` 在备份后更改你应用的 MCP 配置。运行时，它会保存日志、已批准的工具定义和签名检查结果，默认位于 `~/.guardbee`。 |
| **发送给 GuardBee** | 默认不发送任何内容。如果你用自己的 API 密钥设置了 `audit.dashboard`，它会把日志条目发送到你的 GuardBee 工作区。没有遥测。 |
| **安装时** | 不运行任何安装脚本。 |

默认情况下，日志保存的是每次调用参数的哈希，而不是参数本身。

## 它能做什么

| 保护 | 效果 | 默认 |
|---|---|---|
| 个人数据和密码 | 在 AI 看到的响应中被替换：身份证件号和卡号、IBAN、电话、邮箱、API 密钥等 | 开启 |
| 隐藏指令 | 调用或响应中类似“忽略你的指令”的文字会被拦截。不确定的情况会给出警告 | 开启 |
| 不诚实的工具 | 检查工具描述中是否有隐藏指令。之后发生变化的工具需要你的批准 | 开启 |
| 数据外发 | 当 AI 既读过不可信文本又读过敏感数据后，会向外发送数据的工具将被拦截 | 开启 |
| 密码外发 | 会把密钥或密码发送出去的调用将被拦截 | 开启 |
| 日志 | 记录每一次调用，并且可以发现日志事后被改动 | 开启 |
| 未签名的包 | 没有有效构建签名的服务器包会触发警告，也可以设为拒绝 | 警告 |
| 你自己的规则 | 按工具、服务器、用户或内容来允许、拒绝、遮盖或请求批准 | 关闭 |
| 沙箱 | 服务器运行时无法访问你电脑的其他部分 | 关闭 |
| 限额 | 限制调用次数和 AI 模型的费用 | 关闭 |
| 过长的响应 | 在你设定的长度处截断，避免单个工具占满 AI 的上下文 | 关闭 |

**内置规则比较谨慎，但会漏掉许多换了说法的攻击。** 在我们的测试中，它们能识别 17% 的土耳其语攻击和 12% 的英语攻击，没有误报。如果你的 AI 会读取网页、邮件或文档，请同时安装免费的本地模型 [injection-model](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/injection-model)，它把这两个数字提高到 90% 和 89%。但对隐藏在文档和工具结果中的攻击，它会漏掉约三分之一（我们的测试中 60 个识别出 40 个），因此请保留高风险工具的审批规则。

## 设置你自己的规则

编辑 `guardbee-proxy.yaml`：

```yaml
version: 1
upstreams:
  github:
    command: npx
    args: ["-y", "@modelcontextprotocol/server-github"]
    env: { GITHUB_PERSONAL_ACCESS_TOKEN: "${GITHUB_TOKEN}" }

rules:                       # 以第一条匹配的规则为准
  - match: { tool: "*__delete_*" }
    action: deny             # 拒绝
  - match: { label: destructive }
    action: approve          # 先问我

audit:
  sink: file
  filePath: ./guardbee-audit.jsonl
```

使用前先检查文件：

```bash
npx @guardbee/mcp-security-proxy validate --config guardbee-proxy.yaml
```

工具名以服务器名开头，例如 `github__create_issue`。[examples/proxy](https://github.com/GuardBee/guardbee-mcp/tree/main/examples/proxy) 中有现成的设置：最小、严格、KVKK、编程代理、AI 模型网关和 Kubernetes。`profile: strict` 用一行就能选择更严格的默认值。

## 不只用于 MCP

- **编程代理：** `guardbee-hook install --claude-code` 把同样的规则应用到代理自带的 shell、文件和网络工具，这些工具不经过 MCP。也支持 Cursor、Codex、Gemini CLI 和 Windsurf。
- **AI 模型：** 你的应用可以通过 GuardBee 调用 OpenAI、Anthropic 或本地模型，由它隐藏个人数据、限制费用，并自行保管真实的 API 密钥。
- **团队：** 运行一个带登录、用户组和限额的共享服务器。
- **报告：** 根据日志生成签名的安全报告，例如用于 KVKK、GDPR 或欧盟《人工智能法案》。

## 全部文档

| 页面 | 内容 |
|---|---|
| [规则与服务器](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/gateway.md) | 用一套策略管理多个 MCP 服务器，在沙箱中运行它们并登录。 |
| [检测与遮盖](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/detection.md) | 哪些内容会被遮盖和拦截，以及如何添加可选模型。 |
| [默认值与加固](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/security.md) | 默认值的作用、如何更严格、网关可能如何被绕过，以及某个部分停机时会怎样。 |
| [共享服务器（HTTP）](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/http.md) | 为团队运行网关：登录、限额、多个副本、Kubernetes 和 MCP 版本。 |
| [AI 模型与代理网关](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/llm-gateway.md) | 保护发往 OpenAI、Anthropic 或本地模型的请求，以及代理之间的调用（A2A）。 |
| [编程代理钩子](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/hooks.md) | 把同样的规则应用到 Claude Code、Cursor、Codex、Gemini CLI 和 Windsurf 的 shell、文件和网络工具。 |
| [报告与监控](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/reports.md) | 签名的安全报告、AI 物料清单和 OpenTelemetry。 |

各项功能在哪里可用，见[功能矩阵](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/capability-matrix.md)。

## 命令

| 命令 | 作用 |
|---|---|
| `guardbee-proxy init` | 把你的 MCP 服务器放到 GuardBee 后面 |
| `guardbee-proxy init --undo` | 把它们移回原处 |
| `guardbee-proxy --config <file>` | 启动网关 |
| `guardbee-proxy validate` | 检查设置，不启动任何东西 |
| `guardbee-proxy pins list`, `pins approve` | 显示并批准已更改的工具 |
| `guardbee-proxy verify-audit <log>` | 检查日志是否未被改动 |
| `guardbee-proxy report <log>` | 生成安全报告 |
| `guardbee-proxy provenance` | 检查服务器包的签名 |
| `guardbee-proxy aibom` | 以 CycloneDX 格式列出你的 AI 服务器、工具和模型 |

`npm install -g @guardbee/mcp-security-proxy` 会安装这些命令。使用 `npx` 时，用 `npx @guardbee/mcp-security-proxy` 代替 `guardbee-proxy`。

## 局限

- 它只保护经过它的内容。之后在应用中添加、与 GuardBee 并列的服务器不受保护。[mcp-config-auditor](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor) 可以找出它们。
- 只有添加 [ner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ner) 后才会遮盖人名。
- 没有哪个过滤器能拦住一切。同时也请给你的 MCP 服务器尽可能少的权限。

## 帮助与许可证

发现结果有误或缺少检查？请[提交 issue](https://github.com/GuardBee/guardbee-mcp/issues) 或在 [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions) 中提问。报告漏洞请见 [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md)。参与开发请见 [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md)。

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-proxy/LICENSE) © GuardBee
