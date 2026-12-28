# @guardbee/mcp-rug-pull-detector

[🇬🇧 English](README.md) | [🇹🇷 Türkçe](TR.md) | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | **🇰🇷 한국어** | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

> 이 문서는 짧은 요약입니다. 전체 문서(영어)는 [README.md](README.md)를 참고하세요.

다른 MCP 서버(stdio 또는 Streamable HTTP)에 연결해 tools/list 응답을 기준선으로 저장하고, 승인 후 도구 설명·스키마·주석이 몰래 바뀌는 '러그 풀'을 탐지합니다.

## 설치

```bash
npx -y @guardbee/mcp-rug-pull-detector
```

Claude Desktop:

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

어시스턴트가 로컬 서버를 확인할 수 있게 하려면 MCP 설정 파일을 `GUARDBEE_RUG_PULL_CONFIG`에 지정하세요.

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

어시스턴트는 그 파일에 있는 서버만 시작할 수 있고 다른 명령은 시작할 수 없습니다. 이 설정이 없으면 도구는 원격 서버만 확인합니다. 내 컴퓨터나 사설 네트워크에 있는 서버도 해당 URL이 이 파일에 있어야 합니다. 아래 명령줄에는 필요하지 않습니다.

## MCP 도구

`baseline_server`, `check_server`, `list_baselines`

각 도구의 자세한 설명은 [README.md](README.md)에 있습니다.

## CLI

```bash
npx @guardbee/mcp-rug-pull-detector --help
```

## 라이선스

MIT — [GuardBee](https://guardbee.ai)

## 피드백

질문, 아이디어, 오탐이 있나요? [GitHub Discussions](https://github.com/GuardBee/guardbee-mcp/discussions)에 글을 남기거나 [이슈를 열어](https://github.com/GuardBee/guardbee-mcp/issues) 주세요. GuardBee가 도움이 되었다면 [저장소](https://github.com/GuardBee/guardbee-mcp)에 ⭐를 눌러 다른 사람도 찾을 수 있게 해 주세요.
