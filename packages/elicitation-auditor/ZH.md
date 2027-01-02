# @guardbee/mcp-elicitation-auditor

[🇬🇧 English](README.md) | [🇹🇷 Türkçe](TR.md) | **🇨🇳 中文** | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

> 这是简短摘要。完整文档（英文）见 [README.md](README.md)。

检查 MCP 服务器代码中不安全的 elicitation 模式：索要密钥的表单、直接指向第三方授权端点的 URL 模式，以及 URL 中的凭据或个人数据。

## 安装

```bash
npx -y @guardbee/mcp-elicitation-auditor
```

Claude Desktop：

```json
{
  "mcpServers": {
    "elicitation-auditor": {
      "command": "npx",
      "args": [
        "-y",
        "@guardbee/mcp-elicitation-auditor"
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
npx @guardbee/mcp-elicitation-auditor --help
```

## 许可证

MIT — [GuardBee](https://guardbee.ai)

## 反馈

有问题、想法或误报？请在 [GitHub Discussions](https://github.com/GuardBee/guardbee-mcp/discussions) 发帖或[提交 issue](https://github.com/GuardBee/guardbee-mcp/issues)。如果 GuardBee 对你有帮助，给[仓库](https://github.com/GuardBee/guardbee-mcp)点个 ⭐ 能让更多人发现它。
