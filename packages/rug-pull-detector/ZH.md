# @guardbee/mcp-rug-pull-detector

[🇬🇧 English](README.md) | [🇹🇷 Türkçe](TR.md) | **🇨🇳 中文** | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

> 这是简短摘要。完整文档（英文）见 [README.md](README.md)。

连接到另一个 MCP 服务器（stdio 或 Streamable HTTP），把它的 tools/list 保存为基线，并发现“rug pull”：工具在获得批准后悄悄更改描述、schema 或注解。

## 安装

```bash
npx -y @guardbee/mcp-rug-pull-detector
```

Claude Desktop：

```json
{
  "mcpServers": {
    "rug-pull-detector": {
      "command": "npx",
      "args": [
        "-y",
        "@guardbee/mcp-rug-pull-detector"
      ]
    }
  }
}
```

要让你的助手检查本地服务器，请在 `GUARDBEE_RUG_PULL_CONFIG` 中指定你的 MCP 配置文件：

```json
{
  "mcpServers": {
    "guardbee-rug-pull-detector": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-rug-pull-detector"],
      "env": { "GUARDBEE_RUG_PULL_CONFIG": "/path/to/claude_desktop_config.json" }
    }
  }
}
```

之后助手只能启动该文件中的服务器，不能运行其他命令。没有此设置时，工具只检查远程服务器。位于你的电脑或私有网络中的服务器，其 URL 也必须写在该文件中。下面的命令行不需要此设置。

## MCP 工具

`baseline_server`, `check_server`, `list_baselines`

各工具的详细说明见 [README.md](README.md)。

## CLI

```bash
npx @guardbee/mcp-rug-pull-detector --help
```

## 许可证

MIT — [GuardBee](https://guardbee.ai)

## 反馈

有问题、想法或误报？请在 [GitHub Discussions](https://github.com/GuardBee/guardbee-mcp/discussions) 发帖或[提交 issue](https://github.com/GuardBee/guardbee-mcp/issues)。如果 GuardBee 对你有帮助，给[仓库](https://github.com/GuardBee/guardbee-mcp)点个 ⭐ 能让更多人发现它。
