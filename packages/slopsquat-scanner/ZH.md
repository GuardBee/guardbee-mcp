# @guardbee/mcp-slopsquat-scanner

[🇬🇧 English](README.md) | [🇹🇷 Türkçe](TR.md) | **🇨🇳 中文** | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

> 这是简短摘要。完整文档（英文）见 [README.md](README.md)。

将 package.json、requirements.txt 和 pyproject.toml 中的每个依赖与真实的 npm/PyPI 注册表比对，报告不存在的名称（LLM 幻觉出的依赖，攻击者可以抢先注册，即 slopsquatting）以及刚发布不久的名称。

## 安装

```bash
npx -y @guardbee/mcp-slopsquat-scanner
```

Claude Desktop：

```json
{
  "mcpServers": {
    "slopsquat-scanner": {
      "command": "npx",
      "args": [
        "-y",
        "@guardbee/mcp-slopsquat-scanner"
      ]
    }
  }
}
```

## MCP 工具

`scan_npm`, `scan_pip`, `check_package`, `scan_directory`

各工具的详细说明见 [README.md](README.md)。

## CLI

```bash
npx @guardbee/mcp-slopsquat-scanner --help
```

## 许可证

MIT — [GuardBee](https://guardbee.ai)

## 反馈

有问题、想法或误报？请在 [GitHub Discussions](https://github.com/GuardBee/guardbee-mcp/discussions) 发帖或[提交 issue](https://github.com/GuardBee/guardbee-mcp/issues)。如果 GuardBee 对你有帮助，给[仓库](https://github.com/GuardBee/guardbee-mcp)点个 ⭐ 能让更多人发现它。
