# @guardbee/mcp-reverse-shield

[🇬🇧 English](README.md) | [🇹🇷 Türkçe](TR.md) | **🇨🇳 中文** | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

> 这是简短摘要。完整文档（英文）见 [README.md](README.md)。

一个 MCP 服务器，显示**你发布的应用白白送给逆向工程师的内容**。把它指向*你自己的*构建产物，它会报告逆向工具（jadx、ILSpy、Hopper、浏览器开发者工具等）能轻易得到什么，并为每项发现给出修复方法。支持 Web 包和在线网站（source map、密钥）、Electron（fuses、ASAR）、Android APK/AAB、iOS IPA、Unity、PyInstaller、Java、Flutter、原生二进制文件（ELF、Mach-O、PE）和 .NET。除 `scan_url` 外全部在本地离线运行。每个结果都有 A 到 F 的评级。

## 安装

```json
{
  "mcpServers": {
    "guardbee-reverse-shield": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-reverse-shield"]
    }
  }
}
```

## MCP 工具

`scan_artifact`, `suggest_fixes`, `scan_url`, `list_checks`

详细说明见 [README.md](README.md)。

## 用法

```bash
npx @guardbee/mcp-reverse-shield scan ./dist --fail-on=high
npx @guardbee/mcp-reverse-shield scan ./app/build/outputs/apk/release/app-release.apk
npx @guardbee/mcp-reverse-shield scan https://app.example.com --format=sarif > reverse-shield.sarif
npx @guardbee/mcp-reverse-shield suggest . --format=patch | git apply
```

## 局限

混淆程度只按名称衡量，不看控制流。Web 检查只能看到实际交付的内容，无法判断某个密钥是否可以公开（例如受限的 Firebase Web 密钥）。`suggest_fixes` 覆盖常见的配置写法，应用前请检查 diff。

详细说明见 [README.md](README.md)。

## 许可证

MIT — [GuardBee](https://guardbee.ai)

## 反馈

有问题、想法或误报？请在 [GitHub Discussions](https://github.com/GuardBee/guardbee-mcp/discussions) 发帖或[提交 issue](https://github.com/GuardBee/guardbee-mcp/issues)。如果 GuardBee 对你有帮助，给[仓库](https://github.com/GuardBee/guardbee-mcp)点个 ⭐ 能让更多人发现它。
