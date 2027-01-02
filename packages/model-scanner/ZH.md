# @guardbee/mcp-model-scanner

[🇬🇧 English](README.md) | [🇹🇷 Türkçe](TR.md) | **🇨🇳 中文** | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

> 这是简短摘要。完整文档（英文）见 [README.md](README.md)。

检查机器学习模型文件（PyTorch、pickle、joblib、dill、NumPy、safetensors、Keras/H5、ONNX、GGUF、TensorFlow）和 Hugging Face 仓库的供应链风险：恶意 pickle gadget、伪装的 safetensors 头、通过 Keras Lambda 层执行代码、ONNX 外部数据的路径穿越、GGUF 聊天模板注入，以及会读写文件的 TensorFlow 操作。

## 安装

```bash
npx -y @guardbee/mcp-model-scanner
```

Claude Desktop：

```json
{
  "mcpServers": {
    "model-scanner": {
      "command": "npx",
      "args": [
        "-y",
        "@guardbee/mcp-model-scanner"
      ]
    }
  }
}
```

## MCP 工具

`scan_file`, `scan_directory`, `scan_hf_repo`, `list_patterns`

各工具的详细说明见 [README.md](README.md)。

## CLI

```bash
npx @guardbee/mcp-model-scanner --help
```

## 许可证

MIT — [GuardBee](https://guardbee.ai)

## 反馈

有问题、想法或误报？请在 [GitHub Discussions](https://github.com/GuardBee/guardbee-mcp/discussions) 发帖或[提交 issue](https://github.com/GuardBee/guardbee-mcp/issues)。如果 GuardBee 对你有帮助，给[仓库](https://github.com/GuardBee/guardbee-mcp)点个 ⭐ 能让更多人发现它。
