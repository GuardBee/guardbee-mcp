# GuardBee MCP

[🇬🇧 English](README.md) | [🇹🇷 Türkçe](TR.md) | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | **🇰🇷 한국어** | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![npm](https://img.shields.io/npm/v/@guardbee/mcp-security-proxy.svg?label=mcp-security-proxy)](https://www.npmjs.com/package/@guardbee/mcp-security-proxy)
[![CI](https://github.com/GuardBee/guardbee-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/GuardBee/guardbee-mcp/actions/workflows/ci.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/GuardBee/guardbee-mcp/badge)](https://scorecard.dev/viewer/?uri=github.com/GuardBee/guardbee-mcp)
[![Socket](https://socket.dev/api/badge/npm/package/@guardbee/mcp-security-proxy)](https://socket.dev/npm/package/@guardbee/mcp-security-proxy)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![GuardBee/guardbee-mcp MCP server](https://glama.ai/mcp/servers/GuardBee/guardbee-mcp/badges/score.svg)](https://glama.ai/mcp/servers/GuardBee/guardbee-mcp)

AI 어시스턴트와 에이전트를 위한 무료 오픈 소스 보안 도구입니다. AI가 보기 전에 개인정보와 비밀번호를 가리고, 숨은 지시를 차단하고, 코드, 패키지, MCP 서버의 보안 문제를 검사합니다. 내 컴퓨터에서 실행됩니다.

MCP(Model Context Protocol)는 Claude, Cursor 같은 앱이 파일, 데이터베이스, 다른 도구에 연결하는 방식입니다.

![에이전트가 GuardBee를 거쳐 CRM을 호출하는 모습: 개인정보는 가려지고, 프롬프트 인젝션은 차단되며, 신뢰할 수 없는 내용과 민감한 내용을 읽은 뒤 데이터를 밖으로 보내는 것은 거부됨](docs/demo.gif)

## 시작하기

**사용 중인 AI 앱을 보호하세요.** 먼저 설정을 백업한 뒤 MCP 서버를 GuardBee 뒤로 옮깁니다.

```bash
npx -y @guardbee/mcp-security-proxy@^1 init --client claude-desktop   # 또는 cursor, vscode, windsurf 등
```

그런 다음 앱을 다시 시작하세요. `--dry-run`을 붙이면 적용하지 않고 변경 내용만 볼 수 있고, `--undo`로 되돌릴 수 있습니다.

**프로젝트를 검사하세요.** 별도 설정이 필요 없습니다.

```bash
npx -y @guardbee/mcp-secret-scanner scan . --history      # 유출된 키와 비밀번호, Git 기록 포함
npx -y @guardbee/mcp-owasp-scan scan . --fail-on=high     # OWASP MCP Top 10 기준으로 MCP 서버 검사
npx -y @guardbee/mcp-config-auditor discover              # 이 컴퓨터에 설치된 MCP 서버
```

**어시스턴트에게 검사 기능을 주면** 요청만 하면 됩니다.

```bash
claude mcp add guardbee-security-suite -- npx -y @guardbee/security-suite serve
```

컨테이너, Helm, IDE, 코딩 에이전트 훅, CI는 [INSTALL.md](INSTALL.md)에 있습니다.

## 개인정보 보호

- **텔레메트리가 없습니다.** 패키지는 GuardBee로 사용 데이터를 보내지 않습니다.
- **계정이 필요 없습니다.** GuardBee 계정과 함께 작동하는 세 패키지만 예외입니다.
- GuardBee 패키지에는 **설치 스크립트가 없습니다.** 선택 사항인 로컬 모델이 쓰는 `onnxruntime-node`에는 하나 있습니다.
- 각 패키지 페이지에 연결 대상, 읽는 것, 변경하는 것이 적혀 있습니다.

## 패키지

### 실행 중인 AI 보호하기

| 패키지 | 하는 일 또는 검사 내용 |
|---|---|
| [security-proxy](packages/security-proxy/KO.md) | AI 앱과 MCP 서버 사이에서 개인정보를 가리고, 공격을 차단하고, 로그를 남김 |
| [db-gateway](packages/db-gateway/KO.md) | 데이터베이스의 모든 내용을 보여 주지 않고 AI가 사용하게 함 |
| [injection-model](packages/injection-model/KO.md) | AI에 대한 공격을 알아보는 작은 로컬 모델 |
| [ner](packages/ner/KO.md) | 터키어 텍스트에서 이름을 찾아 가릴 수 있게 함 |

### 여러 가지를 한 번에 검사하기

| 패키지 | 하는 일 또는 검사 내용 |
|---|---|
| [security-suite](packages/security-suite/KO.md) | 한 번 설치로 31가지 검사 |
| [owasp-scan](packages/owasp-scan/KO.md) | OWASP MCP Top 10 기준으로 MCP 서버 검사 |

### 코드 검사하기

| 패키지 | 하는 일 또는 검사 내용 |
|---|---|
| [secret-scanner](packages/secret-scanner/KO.md) | 파일과 Git 기록의 키와 비밀번호 |
| [ai-code-scanner](packages/ai-code-scanner/KO.md) | 코드에서 AI 모델을 안전하지 않게 사용하는 부분 |
| [agent-graph-auditor](packages/agent-graph-auditor/KO.md) | 어떤 에이전트가 어떤 위험한 도구에 닿을 수 있는지 |
| [a2a-auditor](packages/a2a-auditor/KO.md) | Agent2Agent(A2A) 에이전트 |
| [memory-poisoning-scanner](packages/memory-poisoning-scanner/KO.md) | 낯선 사람이 오염시킬 수 있는 에이전트 메모리 |
| [unbounded-consumption-auditor](packages/unbounded-consumption-auditor/KO.md) | 막대한 AI 요금을 낼 수 있는 코드 |
| [reverse-shield](packages/reverse-shield/KO.md) | 배포한 앱이 드러내는 정보 |

### 직접 만든 MCP 서버 검사하기

| 패키지 | 하는 일 또는 검사 내용 |
|---|---|
| [mcp-server-auditor](packages/mcp-server-auditor/KO.md) | MCP 서버의 안전하지 않은 코드 |
| [tool-poisoning-scanner](packages/tool-poisoning-scanner/KO.md) | 정직하지 않은 도구 설명 |
| [oauth-auditor](packages/oauth-auditor/KO.md) | MCP 서버의 로그인과 토큰 실수 |
| [audit-gap-auditor](packages/audit-gap-auditor/KO.md) | MCP 서버의 누락되거나 안전하지 않은 로그 |
| [context-oversharing-auditor](packages/context-oversharing-auditor/KO.md) | 너무 많은 정보를 드러내는 도구 |
| [elicitation-auditor](packages/elicitation-auditor/KO.md) | 사용자에게 정보를 요청하는 안전하지 않은 방식 |

### 설치하는 것 검사하기

| 패키지 | 하는 일 또는 검사 내용 |
|---|---|
| [mcp-config-auditor](packages/mcp-config-auditor/KO.md) | MCP 서버의 설정 상태 |
| [rug-pull-detector](packages/rug-pull-detector/KO.md) | 승인 후에 바뀌는 MCP 서버 |
| [toxic-flow-auditor](packages/toxic-flow-auditor/KO.md) | 조합하면 데이터를 훔칠 수 있는 도구 |
| [dependency-auditor](packages/dependency-auditor/KO.md) | 알려진 보안 취약점이 있는 패키지 |
| [slopsquat-scanner](packages/slopsquat-scanner/KO.md) | 존재하지 않는 패키지 이름 |
| [model-scanner](packages/model-scanner/KO.md) | 코드를 실행할 수 있는 AI 모델 파일 |

### 문서와 프롬프트 검사하기

| 패키지 | 하는 일 또는 검사 내용 |
|---|---|
| [prompt-injection-scanner](packages/prompt-injection-scanner/KO.md) | 문서와 웹 페이지의 숨은 지시 |
| [prompt-leak-scanner](packages/prompt-leak-scanner/KO.md) | 프롬프트의 키와 개인정보 |
| [document-scanner](packages/document-scanner/KO.md) | PDF와 이미지의 개인정보 |
| [threat-rules](packages/threat-rules/KO.md) | AI 에이전트에 대한 알려진 공격과 텍스트 비교 |

### 웹사이트, 도메인, 서버 검사하기

| 패키지 | 하는 일 또는 검사 내용 |
|---|---|
| [ssl-inspector](packages/ssl-inspector/KO.md) | TLS 인증서와 설정 |
| [dns-intelligence](packages/dns-intelligence/KO.md) | DNS와 이메일 설정 |
| [vector-store-scanner](packages/vector-store-scanner/KO.md) | 비밀번호 없이 열려 있는 벡터 데이터베이스 |
| [llm-redteam](packages/llm-redteam/KO.md) | 챗봇을 속일 수 있는지 여부 |

### GuardBee 계정 사용하기

| 패키지 | 하는 일 또는 검사 내용 |
|---|---|
| [vulnerability-scanner](packages/vulnerability-scanner/KO.md) | GuardBee 스캔으로 웹사이트 검사 |
| [compliance-checker](packages/compliance-checker/KO.md) | KVKK, GDPR, CCPA |
| [security-engineer](packages/security-engineer/KO.md) | GuardBee가 찾은 문제의 수정 |

### Claude 사용량 살펴보기

| 패키지 | 하는 일 또는 검사 내용 |
|---|---|
| [claude-usage-guard](packages/claude-usage-guard/KO.md) | Claude 한도가 어디에 쓰이는지, 다른 것이 쓰고 있는지 |
| [token-optimizer](packages/token-optimizer/KO.md) | Claude Code가 토큰을 많이 쓰는 이유와 줄이는 방법 |

### 개발자용

| 패키지 | 하는 일 또는 검사 내용 |
|---|---|
| [guard-core](packages/guard-core/KO.md) | 라이브러리로 제공되는 탐지 규칙 |
| [telemetry](packages/telemetry/KO.md) | 더 이상 어떤 패키지에서도 사용하지 않음 |

어떤 시스템, 언어, 연결 방식에서 무엇이 작동하는지는 [기능 표](docs/capability-matrix.md)에 있습니다.

## 얼마나 잘 작동하나

다른 도구가 더 나은 부분까지 포함해 테스트 데이터와 결과를 공개합니다.

| 테스트 | 측정 내용 | 결과 |
|---|---|---|
| [터키 개인정보](packages/pii-bench) | 신분증, 카드, 전화번호, IBAN, 이메일 등 | 모두 찾아냄. 문제없는 문서의 8.1%에서 오탐 |
| [이름](packages/pii-bench) | 어려운 터키 이름, 선택 모델 사용 | F1 점수 100점 만점에 97.1 |
| [숨은 지시](packages/injection-bench) | 내장 규칙이 잡은 공격 | 터키어 17%, 영어 12%, 오탐 없음 |
| [숨은 지시](packages/injection-bench) | 선택 사항인 [로컬 모델](packages/injection-model/README.md) 사용 | 짧은 텍스트에서 오탐이 많아 현재 권장하지 않음 |
| [MCP 공격](packages/mcp-bench) | 규칙이 잡은 정직하지 않은 도구 설명 | 33%. `mcp-guardian`은 47%를 잡지만 오탐이 더 많음 |
| [속도](packages/gateway-bench) | 작은 호출에 게이트웨이가 더하는 시간 | Apple M1 Max에서 약 0.4 ms |

이 테스트는 저희가 직접 만들었고 일부는 규모가 작으므로, 약속이 아니라 비교 자료로 봐 주세요. 각 페이지에서 한계를 설명합니다.

공식 MCP Registry에 있는 서버의 [보안 등급 목록](https://guardbee.github.io/guardbee-mcp/)도 있습니다.

## 더 보기

- [예제](examples): 바로 쓸 수 있는 설정, 클라이언트 설정, CI 파일. [examples/demo](examples/demo)는 위에 나온 데모를 실행합니다.
- [프록시 문서](docs/proxy)와, MCP 서버의 변화를 알아차리는 [잠금 파일](docs/lockfile.md)
- 프로젝트의 [CHANGELOG.md](CHANGELOG.md)와 각 패키지의 `CHANGELOG.md`

## 도움말

[Discussions](https://github.com/GuardBee/guardbee-mcp/discussions)에서 질문하거나 [이슈를 여세요](https://github.com/GuardBee/guardbee-mcp/issues). 보안 문제는 [SECURITY.md](SECURITY.md)에 설명된 대로 비공개로 신고해 주세요.

## 개발

```bash
pnpm install
pnpm build
pnpm test
```

패키지는 `packages/`에 있으며 pnpm workspaces와 Turborepo를 사용합니다. 패키지를 바꾸는 풀 리퀘스트에는 changeset(`pnpm changeset`)을 추가하세요. 버전 풀 리퀘스트가 병합되면 자동으로 게시됩니다. [CONTRIBUTING.md](CONTRIBUTING.md)를 참고하세요.

1.0 이상의 패키지는 [유의적 버전](https://semver.org)을 따릅니다. 명령, 도구 이름, 설정, 내보낸 함수의 호환성은 새 주 버전에서만 깨집니다. 부 버전에 새 검사가 추가될 수 있으므로 검사 결과가 이전보다 많아질 수 있습니다. 0.x 패키지는 부 버전 사이에도 바뀔 수 있습니다.

서버는 MCP 버전 2026-07-28과 2025-11-25를 지원합니다.

## 라이선스

[MIT](LICENSE)
