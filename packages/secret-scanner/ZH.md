# @guardbee/mcp-secret-scanner

[🇬🇧 English](README.md) | [🇹🇷 Türkçe](TR.md) | **🇨🇳 中文** | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-secret-scanner.svg)](https://www.npmjs.com/package/@guardbee/mcp-secret-scanner)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-secret-scanner.svg)](https://www.npmjs.com/package/@guardbee/mcp-secret-scanner)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/secret-scanner/LICENSE)

找出遗留在你的文件、Git 历史，或编程代理保存在你电脑上的聊天记录中的 API 密钥、密码和私钥。所有报告中的值都会被遮盖。在你的机器上运行，不需要账户或 API 密钥。

## 安装

**Claude Code**

```bash
claude mcp add guardbee-secret-scanner -- npx -y @guardbee/mcp-secret-scanner
```

**Claude Desktop、Cursor 和其他 MCP 客户端**

```json
{
  "mcpServers": {
    "guardbee-secret-scanner": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-secret-scanner"]
    }
  }
}
```

**不使用 MCP 客户端**

```bash
npx @guardbee/mcp-secret-scanner scan .
```

需要 Node.js 18 或更高版本。

## 试一试

问你的助手：

> 这个项目里有机密信息吗，包括 Git 历史？

你会得到类似这样的报告：

```
🔴 [CRITICAL] GitHub Personal Access Token
   File    : config.ts:1:23
   Match   : ghp_********************PZqZ
   Context : export const token = "ghp_********************PZqZ";
```

## 访问与隐私

| | |
|---|---|
| **连接到** | 不连接任何地方，除非你用 `--verify` 运行 CLI。该选项会把找到的每个密钥向其自己的提供商发送一次，询问它是否仍然有效。助手无法使用它。 |
| **读取** | 你指定的文件、文件夹和 Git 仓库。`scan_agent_history` 还会读取你主目录中 Claude Code、Codex、Gemini CLI 和 Continue 的聊天记录，仅在你要求时才读取。 |
| **更改** | 不更改任何内容，除了使用 `--write-baseline` 时的基线文件（其中是哈希，不是机密）和运行 `install-hook` 时的 Git 钩子。 |
| **发送给 GuardBee** | 不发送任何内容。没有遥测，不需要账户。 |
| **安装时** | 不运行任何安装脚本。 |

你的助手看到的是遮盖后的报告：值的前四个和后四个字符，绝不会是完整的值。

## 工具

| 工具 | 用途 |
|---|---|
| `scan_text` | 检查你粘贴的文本 |
| `scan_file` | 检查一个文件 |
| `scan_directory` | 检查一个文件夹及其中的所有内容 |
| `scan_git` | 检查已暂存的更改，或所有提交过的每一行 |
| `scan_agent_history` | 检查这台电脑上编程代理的聊天记录 |
| `list_patterns` | 查看它认识的所有机密类型 |

## 它能发现什么

78 种机密信息，包括：

| 类型 | 示例 |
|---|---|
| 云与托管 | AWS, Google, Azure, DigitalOcean, Cloudflare, Vercel, Heroku, Fly.io |
| AI | OpenAI, Anthropic, Hugging Face, Groq, OpenRouter, Perplexity, Replicate |
| 代码与包 | GitHub, GitLab, npm, PyPI, Docker Hub |
| 支付 | Stripe, Square, Shopify, iyzico, PayTR |
| 消息 | Slack, Discord, Telegram, Twilio, SendGrid, Netgsm, İleti Merkezi |
| 数据库 | 包含密码的 PostgreSQL、MySQL、MongoDB 和 Redis 地址 |
| 密钥与令牌 | 私钥（RSA、EC、OpenSSH、PGP）、JWT、Vault、1Password |

即使不认识提供商，它也会报告以 `client_secret` 之类名称保存的随机样式的值（`high_entropy_secret`）。占位符和 `${VAR}` 这样的引用会被忽略。

## 常见任务

```bash
# 从现在起检查每次提交：为此仓库添加 Git pre-commit 钩子
npx @guardbee/mcp-secret-scanner install-hook
npx @guardbee/mcp-secret-scanner uninstall-hook

# 只检查你即将提交的内容
npx @guardbee/mcp-secret-scanner scan --staged

# 检查每个提交：已删除的密钥仍在历史中
npx @guardbee/mcp-secret-scanner scan . --history
npx @guardbee/mcp-secret-scanner scan . --history=main..HEAD

# 接受目前的发现，之后只报告新的
npx @guardbee/mcp-secret-scanner scan . --write-baseline=.guardbee-secrets-baseline.json
npx @guardbee/mcp-secret-scanner scan . --baseline=.guardbee-secrets-baseline.json

# 检查编程代理的聊天记录
npx @guardbee/mcp-secret-scanner scan --agent-history

# 向每个提供商询问密钥是否仍然有效，仅在有效时失败
npx @guardbee/mcp-secret-scanner scan . --verify --fail-on=live
```

`--verify` 支持 GitHub、GitLab、OpenAI、Anthropic、Slack、Stripe、Hugging Face、npm、SendGrid、Groq、OpenRouter 和 DigitalOcean。

如果仓库已有 pre-commit 钩子（例如来自 Husky），`install-hook` 不会改动它，而是显示需要添加进去的那一行。

**发现了真实的密钥？** 请先在提供商处将其吊销。如果它曾被提交、推送或粘贴到聊天中，仅从文件中删除是不够的。

## 添加你自己的模式

把只有你公司使用的格式写入 JSON 文件，用 `--rules=secret-rules.json` 传入，或在 `guardbee.yml` 中指定：

```json
[
  { "id": "acme_token", "name": "Acme token", "pattern": "ACME-[0-9]{8}", "severity": "critical", "allowlist": ["ACME-0{8}"] }
]
```

`id` 和 `pattern`（JavaScript 正则表达式）是必填项。不设置时 `severity` 为 `high`，`allowlist` 存放要忽略的模式，`flags` 可取 `i`、`m`、`s` 或 `u`。文件中的错误会让扫描报错并停止，因此损坏的规则绝不会看起来像没有问题。你自己的模式在命令行中有效，在 MCP 工具中无效。

## 在 CI 中使用

```yaml
name: secret-scanner
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0 # --history 需要
      - run: npx -y @guardbee/mcp-secret-scanner scan . --history --fail-on=high
```

| 选项 | 默认值 | 效果 |
|---|---|---|
| `--fail-on=<level>` | `any` | 发现达到或高于此严重程度的问题时失败：`critical`、`high`、`medium`、`low`。`any` 表示任何发现都失败，`none` 表示从不失败 |
| `--format=json`, `--format=sarif` | `text` | `json` 用于脚本，`sarif` 用于 GitHub code scanning 和其他读取 SARIF 的工具 |
| `--max-files=<n>` | `5000` | 检查这么多文件后停止 |
| `--no-entropy` | 关闭 | 跳过对随机样式值的检查 |
| `--entropy` | 关闭 | 配合 `--agent-history`：同时检查随机样式的值 |
| `--home=<dir>` | 你的主目录 | 配合 `--agent-history`：在此文件夹下查找 |
| `--rules=<file.json>` | 无 | 同时查找你自己的模式 |
| `--max-commits=<n>` | 全部 | 限制 `--history` 回溯的范围 |

退出码：`0` 没有达到阈值的发现，`1` 有发现，`2` 参数错误或出错。

你可以把设置放在 `guardbee.yml` 中；命令行选项优先：

```yaml
secret-scanner:
  fail-on: high
  max-files: 5000
  rules: ./secret-rules.json # 你自己的模式
  allowlist: # 要忽略的值
    - "EXAMPLE_KEY"
  exclude:
    - ".test.ts"
    - "fixtures/"
```

## 局限

- 格式未知且以普通名称保存的机密可能会被漏掉。
- 超过 1 MB 的文件会被跳过，但 `.jsonl`、`.ndjson`、`.ipynb` 和 `.log` 除外，它们会逐行读取。
- 它查找的是凭据，不是个人数据。文档和个人数据请使用 [document-scanner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/document-scanner)。

## 帮助与许可证

发现结果有误或缺少检查？请[提交 issue](https://github.com/GuardBee/guardbee-mcp/issues) 或在 [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions) 中提问。报告漏洞请见 [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md)。参与开发请见 [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md)。

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/secret-scanner/LICENSE) © GuardBee
