# @guardbee/mcp-a2a-auditor

[![Listed on AgentHub](https://myagenthub.cn/badge/io.github.4hmetuyar/a2a-auditor)](https://myagenthub.cn/p/io.github.4hmetuyar/a2a-auditor)

[🇬🇧 English](README.md) | [🇹🇷 Türkçe](TR.md) | **🇨🇳 中文** | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

> 这是简短摘要。完整文档（英文）见 [README.md](README.md)。

检查实现 Agent2Agent（A2A）协议的代码：没有认证的推送通知 webhook（SSRF）、不要求认证的 Agent Card，以及公开提供的 Agent Card 中的凭据。

## 安装

```bash
npx -y @guardbee/mcp-a2a-auditor
```

Claude Desktop：

```json
{
  "mcpServers": {
    "a2a-auditor": {
      "command": "npx",
      "args": [
        "-y",
        "@guardbee/mcp-a2a-auditor"
      ]
    }
  }
}
```

## MCP 工具

`scan_text`, `scan_file`, `scan_directory`, `list_patterns`

各工具的详细说明见 [README.md](README.md)。

## CLI

```bash
npx @guardbee/mcp-a2a-auditor --help
```

## 许可证

MIT — [GuardBee](https://guardbee.ai)

## 反馈

有问题、想法或误报？请在 [GitHub Discussions](https://github.com/GuardBee/guardbee-mcp/discussions) 发帖或[提交 issue](https://github.com/GuardBee/guardbee-mcp/issues)。如果 GuardBee 对你有帮助，给[仓库](https://github.com/GuardBee/guardbee-mcp)点个 ⭐ 能让更多人发现它。
