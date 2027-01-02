# @guardbee/mcp-context-oversharing-auditor

[🇬🇧 English](README.md) | [🇹🇷 Türkçe](TR.md) | **🇨🇳 中文** | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

> 这是简短摘要。完整文档（英文）见 [README.md](README.md)。

按 OWASP MCP10:2025（上下文过度共享）检查智能体/MCP 代码：完整的会话或记忆导出、跨用户的上下文、通过工具泄露的系统提示词，以及没有过滤条件的向量检索。

## 安装

```bash
npx -y @guardbee/mcp-context-oversharing-auditor
```

Claude Desktop：

```json
{
  "mcpServers": {
    "context-oversharing-auditor": {
      "command": "npx",
      "args": [
        "-y",
        "@guardbee/mcp-context-oversharing-auditor"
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
npx @guardbee/mcp-context-oversharing-auditor --help
```

## 许可证

MIT — [GuardBee](https://guardbee.ai)

## 反馈

有问题、想法或误报？请在 [GitHub Discussions](https://github.com/GuardBee/guardbee-mcp/discussions) 发帖或[提交 issue](https://github.com/GuardBee/guardbee-mcp/issues)。如果 GuardBee 对你有帮助，给[仓库](https://github.com/GuardBee/guardbee-mcp)点个 ⭐ 能让更多人发现它。
