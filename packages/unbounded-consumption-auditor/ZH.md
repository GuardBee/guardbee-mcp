# @guardbee/mcp-unbounded-consumption-auditor

[🇬🇧 English](README.md) | [🇹🇷 Türkçe](TR.md) | **🇨🇳 中文** | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

> 这是简短摘要。完整文档（英文）见 [README.md](README.md)。

查找 LLM/智能体应用代码中的无限消耗模式（“Denial of Wallet”，OWASP LLM Top 10 2025 的 LLM10）：缺少输出 token 上限、没有超时的 LLM HTTP 调用、无上限的工具或重试循环、被关闭的安全限制，以及没有速率限制的 MCP 工具。

## 安装

```bash
npx -y @guardbee/mcp-unbounded-consumption-auditor
```

Claude Desktop：

```json
{
  "mcpServers": {
    "unbounded-consumption-auditor": {
      "command": "npx",
      "args": [
        "-y",
        "@guardbee/mcp-unbounded-consumption-auditor"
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
npx @guardbee/mcp-unbounded-consumption-auditor --help
```

## 许可证

MIT — [GuardBee](https://guardbee.ai)

## 反馈

有问题、想法或误报？请在 [GitHub Discussions](https://github.com/GuardBee/guardbee-mcp/discussions) 发帖或[提交 issue](https://github.com/GuardBee/guardbee-mcp/issues)。如果 GuardBee 对你有帮助，给[仓库](https://github.com/GuardBee/guardbee-mcp)点个 ⭐ 能让更多人发现它。
