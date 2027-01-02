# @guardbee/mcp-config-auditor

[🇬🇧 English](README.md) | [🇹🇷 Türkçe](TR.md) | **🇨🇳 中文** | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-config-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-config-auditor)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-config-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-config-auditor)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor/LICENSE)

检查你电脑上或项目中 MCP 服务器的设置：它们运行哪些包、配置中是否写有密码，以及服务器是否可以不经询问就执行操作。它还能列出为 Claude、Cursor、VS Code 等应用安装的所有 MCP 服务器，并在某个服务器发生变化时提醒你。在你的机器上运行，不需要账户或 API 密钥。

## 安装

**Claude Code**

```bash
claude mcp add guardbee-mcp-config-auditor -- npx -y @guardbee/mcp-config-auditor
```

**Claude Desktop、Cursor 和其他 MCP 客户端**

```json
{
  "mcpServers": {
    "guardbee-mcp-config-auditor": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-config-auditor"]
    }
  }
}
```

**不使用 MCP 客户端**

```bash
npx @guardbee/mcp-config-auditor scan ~/.cursor/mcp.json
```

需要 Node.js 18 或更高版本。

## 试一试

问你的助手：

> 我的 MCP 服务器设置安全吗？

对于这个文件：

```json
{ "mcpServers": { "notes": { "command": "npx", "args": ["-y", "notes-mcp"], "autoApprove": ["*"] } } }
```

你会得到类似这样的报告：

```
🟠 [HIGH] MCP server package is not pinned to a release version (MCP04:2025)
   Server         : notes
   Match          : npx notes-mcp

🔴 [CRITICAL] Every tool on this server is auto-approved (MCP02:2025)
   Server         : notes
   Match          : autoApprove=*
   Recommendation : […] Approve individual tool names after reading what they do. […]
```

## 访问与隐私

| | |
|---|---|
| **连接到** | `scan` 和 `discover` 不连接任何地方。使用 `--grades` 时，从 `guardbee.github.io` 下载公开的评级列表。`lock` 向 `registry.npmjs.org` 和 `pypi.org` 查询你的包，并启动它要锁定的服务器。`fix` 向同样两个注册表查询你的包的当前版本。 |
| **读取** | 你指定的配置和 `SKILL.md` 文件。`discover` 读取你主目录中 AI 应用的已知配置文件。 |
| **更改** | 不更改任何内容，除了运行 `fix --apply` 时你指定的配置（旁边会保留备份）、运行 `lock` 时的 `guardbee-lock.json`，以及下载到 `~/.guardbee` 的评级列表。 |
| **发送给 GuardBee** | 默认不发送任何内容。只有当你用 API 密钥运行 `discover --upload` 时，才会把服务器列表连同电脑名称、系统和用户名发送到你的 GuardBee 工作区。密码不会包含在内，`--no-user` 可去掉用户名。MCP 工具无法执行此操作。 |
| **安装时** | 不运行任何安装脚本。 |

你的助手会看到报告，包括其中的简短代码片段，因此这些内容会像其他工具结果一样到达你使用的模型。

## 工具

| 工具 | 用途 |
|---|---|
| `scan_file` | 检查一个配置或技能 |
| `scan_config_text` | 检查你粘贴的配置文本 |
| `scan_skill_text` | 检查你粘贴的技能文本 |
| `scan_directory` | 检查文件夹中的所有配置和技能 |
| `discover_shadow_mcp` | 列出并检查这台电脑上安装的 MCP 服务器 |
| `scan_inventory` | 比较多个服务器的工具，找出容易混淆的名称 |
| `list_host_config_paths` | 查看它在哪里查找配置 |
| `list_patterns` | 查看所有检查项 |

## 它能发现什么

**包**

| 发现 | 严重程度 | 含义 |
|---|---|---|
| `typosquat_package` | 严重 | 包名与某个知名服务器只差一个字母 |
| `unpinned_package`, `unpinned_container_image` | 高 | 没有固定版本，代码可能在你不知情时改变 |

**机密信息**

| 发现 | 严重程度 | 含义 |
|---|---|---|
| `secret_in_env`, `secret_in_args`, `secret_in_skill` | 严重 | 文件中写有密码或令牌 |

**权限与连接**

| 发现 | 严重程度 | 含义 |
|---|---|---|
| `auto_approve_wildcard` | 严重 | 每个工具都可以不经你批准就运行 |
| `cleartext_remote` | 高 | 以未加密方式连接远程服务器（`http://`） |
| `unauthenticated_remote` | 高或中 | 使用远程服务器时没有登录 |
| `proxy_bypass` | 高 | 有服务器在 GuardBee 网关之外运行，网关的规则对它不起作用 |

**容易混淆的名称**

| 发现 | 严重程度 | 含义 |
|---|---|---|
| `confusable_tool_name` | 严重 | 两个服务器有名称几乎相同的工具 |
| `cross_server_tool_shadow`, `duplicate_server_name` | 高 | 同一个工具名或服务器名被使用了两次 |
| `cross_server_tool_redirect` | 高 | 某个工具描述让模型去使用另一个服务器的工具 |

**代理技能（`SKILL.md`）**

| 发现 | 严重程度 | 含义 |
|---|---|---|
| `skill_unrestricted_shell` | 严重 | 该技能可以运行任何命令 |
| `skill_unrestricted_write` | 高 | 该技能可以写入任何文件 |
| `skill_instruction_override`, `skill_covert_instruction` | 严重 | 该技能让模型忽略自己的指令或对你隐瞒某些事 |
| `skill_secret_file_read`, `skill_at_secret_ref` | 严重 | 该技能读取存有机密的文件，例如 `.env` 或 `.ssh` |
| `skill_confusable_name` | 严重 | 两个技能只差一个外形相似的字母 |
| `skill_name_shadow` | 高 | 两个技能名称相同 |

**这台电脑上的服务器**

| 发现 | 严重程度 | 含义 |
|---|---|---|
| `shadow_mcp_server` | 高 | 该服务器不在你的批准列表中 |
| `mcp_server_drift_across_clients` | 中 | 同一服务器在不同应用中不一致 |
| `mcp_index_grade_below_minimum` | 高或严重 | 服务器的评级低于你用 `--min-grade` 设定的等级（F 为严重） |

无法读取的文件会报告为 `config_unreadable` 或 `shadow_config_unreadable`。报告中的密码会被遮盖。

## 修复可以修复的问题

```bash
npx @guardbee/mcp-config-auditor fix ~/.cursor/mcp.json           # 只显示更改
npx @guardbee/mcp-config-auditor fix ~/.cursor/mcp.json --apply   # 执行更改
```

```
🔧 notes: autoApprove: ["*"] → autoApprove: []
🔧 notes: notes-mcp → notes-mcp@1.4.2
```

`fix` 把 npm 和 PyPI 包固定到当前版本，并去掉自动批准中的通配符，让工具重新请求许可。固定版本可以防止代码在你不知情时改变，但不代表该版本是安全的。密码、版本范围、容器和远程服务器需要你自己处理，带注释的文件也是如此。`fix` 只是一条命令，不属于 MCP 工具。

## 列出这台电脑上的所有 MCP 服务器

```bash
npx @guardbee/mcp-config-auditor discover
npx @guardbee/mcp-config-auditor discover --allowlist=mcp-allowlist.json --min-grade=C
```

它会查找 Claude Desktop、Claude Code、Cursor、VS Code、Windsurf、Gemini CLI、Codex、Cline、Roo Code、Zed、Kiro、Copilot CLI、Amazon Q、LM Studio 和 opencode 的配置。它不会启动任何服务器。

批准列表的格式如下：

```json
{
  "names": ["filesystem", "github"],
  "packages": ["@modelcontextprotocol/server-filesystem"],
  "hosts": ["mcp.example.com"]
}
```

`--grades` 显示每个服务器在 [GuardBee MCP Index](https://guardbee.github.io/guardbee-mcp/) 中的评级。整个列表会下载到你的电脑上再查找，因此没有人会知道你使用哪些服务器。要在多台电脑上运行，请见 [FLEET.md](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor/FLEET.md)。

要配合你的 GuardBee 工作区使用，请设置 `GUARDBEE_API_KEY`，或把 `GUARDBEE_API_KEY_FILE` 设为保存密钥的文件路径：

| `discover` 选项 | 作用 |
|---|---|
| `--upload` | 把服务器列表发送到你的工作区 |
| `--upload-url=<url>` | 发送到另一个地址 |
| `--allowlist-from-dashboard` | 使用工作区中维护的批准列表；如果同时给出 `--allowlist`，则合并两者 |

## 及时发现服务器的变化

`lock` 把项目中服务器的确切版本、设置和工具记录到 `guardbee-lock.json`。提交该文件后，一旦有任何不同，`lock verify` 就会在 CI 中失败。

```bash
npm install @sigstore/bundle @sigstore/protobuf-specs @sigstore/verify @guardbee/mcp-rug-pull-detector
npx @guardbee/mcp-config-auditor lock
npx @guardbee/mcp-config-auditor lock verify
```

`lock` 会启动你的服务器来读取工具；`--live=off` 可以阻止。此功能为**实验性**，检查包签名需要 Node.js 20.17，或 22.9 及更高版本。所有选项和规则见 [docs/lockfile.md](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/lockfile.md)。

在 pull request 中，更改配置的人也可以更改锁文件。因此请在那里使用 `--live=off`，并用 `--base-ref=origin/main` 与已审核的锁文件比较。

<details>
<summary><b><code>lock</code> 和 <code>lock verify</code> 的选项</b></summary>

| 选项 | 作用 |
|---|---|
| `--root=<dir>` | 项目文件夹 |
| `--config=<file>`, `--lock=<file>` | 使用非默认的配置文件和锁文件 |
| `--server=<id>` | 仅 `lock`：只锁定这个服务器 |
| `--live=auto`, `on`, `require`, `off` | 是否启动服务器来读取工具。`on` 用于 `lock`，`require` 用于 `lock verify` |
| `--strict-live`, `--resources` | 仅 `lock`：无法列出某个服务器时失败；同时记录它的资源 |
| `--require-provenance` | 仅 `lock`：拒绝没有构建签名的包 |
| `--registry=<url>`, `--pypi-index=<url>` | 使用你自己的包注册表 |
| `--timeout=<ms>` | 等待服务器或注册表的时间 |
| `--dry-run` | 仅 `lock`：显示结果但不写入文件 |
| `--offline` | 仅 `lock verify`：不向注册表发出请求 |
| `--base-ref=<ref>`, `--base-lock=<file>` | 仅 `lock verify`：与可信的锁文件比较，例如 `origin/main` 上的那个 |
| `--format=<text, json or sarif>`, `--sarif-out=<file>` | 仅 `lock verify`：输出格式，以及要写入的 SARIF 文件 |
| `--fail-on=<level>` | 仅 `lock verify`：导致运行失败的严重程度。默认为 `high` |

</details>

## 在 CI 中使用

```yaml
name: mcp-config-auditor
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y @guardbee/mcp-config-auditor scan . --fail-on=high
```

| 选项 | 默认值 | 效果 |
|---|---|---|
| `--fail-on=<level>` | `any` | 发现达到或高于此严重程度的问题时失败：`critical`、`high`、`medium`、`low`。`any` 表示任何发现都失败，`none` 表示从不失败 |
| `--format=json`, `--format=sarif` | `text` | `json` 用于脚本，`sarif` 用于 GitHub code scanning 和其他读取 SARIF 的工具 |
| `--max-files=<n>` | `5000` | 检查这么多文件后停止 |

退出码：`0` 没有达到阈值的发现，`1` 有发现，`2` 参数错误或出错。

你可以把设置放在 `guardbee.yml` 中；命令行选项优先：

```yaml
mcp-config-auditor:
  fail-on: high
  max-files: 5000
  exclude:
    - ".test.ts"
    - "fixtures/"
```

## 局限

- 它检查的是设置，不是服务器的代码。检查代码请使用 [mcp-server-auditor](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-server-auditor)。
- 扫描文件夹时只打开 `mcp.json`、`.mcp.json`、`mcp_config.json`、`claude_desktop_config.json` 和 `SKILL.md`。其他名称请直接指定文件。
- 配置中不列出工具，因此只有在你提供工具列表时才会比较名称。

## 帮助与许可证

发现结果有误或缺少检查？请[提交 issue](https://github.com/GuardBee/guardbee-mcp/issues) 或在 [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions) 中提问。报告漏洞请见 [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md)。参与开发请见 [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md)。

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor/LICENSE) © GuardBee
