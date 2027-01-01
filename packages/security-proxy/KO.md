# @guardbee/mcp-security-proxy

[🇬🇧 English](README.md) | [🇹🇷 Türkçe](TR.md) | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | **🇰🇷 한국어** | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-security-proxy.svg)](https://www.npmjs.com/package/@guardbee/mcp-security-proxy)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-security-proxy.svg)](https://www.npmjs.com/package/@guardbee/mcp-security-proxy)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-proxy/LICENSE)

AI 앱과 MCP 서버 사이에서 지나가는 모든 것을 검사합니다. AI가 보기 전에 개인정보와 비밀번호를 가리고, 숨은 지시를 차단하고, 데이터가 밖으로 전송되는 것을 막고, 모든 호출을 기록합니다. MCP 서버는 그대로 유지됩니다.

```
AI 앱  ──►  GuardBee  ──►  MCP 서버
               │
               ├─ 개인정보와 비밀번호를 가림
               ├─ 숨은 지시를 차단함
               ├─ 데이터가 밖으로 나가는 것을 막음
               ├─ 위험한 작업 전에 물어봄
               └─ 로그를 남김
```

## 설치

이미 사용 중인 MCP 서버를 명령 하나로 GuardBee 뒤로 옮기세요.

```bash
npx -y @guardbee/mcp-security-proxy@^1 init --client claude-desktop --dry-run   # 변경 내용만 표시
npx -y @guardbee/mcp-security-proxy@^1 init --client claude-desktop             # 변경을 적용
```

다른 앱에는 `cursor`, `claude-code`, `vscode`, `windsurf`, `gemini-cli`, `copilot-cli`, `kiro`, `amazon-q`, `lm-studio`, `cline`, `roo-code`를, 다른 설정 파일에는 `--file ./mcp.json`을 사용하세요. 이 명령은 설정을 백업하고, GuardBee 설정을 `~/.guardbee/guardbee-proxy.yaml`에 쓰고, 액세스 토큰을 그곳으로 옮깁니다. 그런 다음 앱을 다시 시작하세요.

되돌리려면 같은 명령을 `--undo`와 함께 실행하세요. 서버가 앱 설정으로 돌아오고, 그 사이에 바꾼 내용은 그대로 남습니다.

```bash
npx -y @guardbee/mcp-security-proxy@^1 init --undo --client claude-desktop
```

<details>
<summary><b>서버 하나만 보호하기</b></summary>

서버 자체의 명령 앞에 GuardBee를 두세요. `--` 뒤의 모든 내용이 그 명령입니다.

```json
{
  "mcpServers": {
    "files": {
      "command": "npx",
      "args": [
        "-y", "@guardbee/mcp-security-proxy",
        "--", "npx", "-y", "@modelcontextprotocol/server-filesystem", "/path/to/folder"
      ]
    }
  }
}
```

이 모드에서는 데이터를 밖으로 보내려는 시도가 차단되지 않고 보고만 되며, 로그에 호출 내용이 포함됩니다.

</details>

컨테이너 이미지, Helm 차트와 그 밖의 설치 방법은 [INSTALL.md](https://github.com/GuardBee/guardbee-mcp/blob/main/INSTALL.md)에 있습니다. Node.js 22.9 이상이 필요합니다.

## 사용해 보기

다음 텍스트가 들어 있는 파일을 읽어 달라고 어시스턴트에게 요청하세요.

```
고객: TC 10000000146, ayse@example.com
```

AI가 받는 내용:

```
고객: TC [TC-KİMLİK], ***@[EMAIL]
```

## 접근과 개인정보 보호

| | |
|---|---|
| **연결 대상** | 설정에 있는 MCP 서버. 기본적으로 시작하는 패키지가 서명되었는지 `registry.npmjs.org`와 Sigstore에도 확인합니다(`provenance.mode: off`로 끌 수 있습니다). 모델, 로그 시스템, 대시보드에는 직접 추가한 경우에만 연결합니다. |
| **읽는 것** | 통과하는 모든 요청과 응답, 그리고 자체 설정. |
| **변경하는 것** | `init`은 백업을 만든 뒤 앱의 MCP 설정을 변경합니다. 실행 중에는 로그, 승인된 도구 정의, 서명 확인 결과를 기본적으로 `~/.guardbee`에 보관합니다. |
| **GuardBee로 보내는 것** | 기본적으로 아무것도 보내지 않습니다. API 키로 `audit.dashboard`를 설정하면 로그 항목을 GuardBee 워크스페이스로 보냅니다. 텔레메트리는 없습니다. |
| **설치 시** | 설치 스크립트를 실행하지 않습니다. |

기본적으로 로그에는 각 호출의 인자가 아니라 인자의 해시가 저장됩니다.

## 하는 일

| 보호 | 동작 | 기본값 |
|---|---|---|
| 개인정보와 비밀번호 | AI가 보는 응답에서 대체됩니다: 신분증 번호와 카드 번호, IBAN, 전화번호, 이메일, API 키 등 | 켜짐 |
| 숨은 지시 | 호출이나 응답에 있는 "지시를 무시하라" 같은 텍스트를 차단합니다. 불분명한 경우에는 경고합니다 | 켜짐 |
| 정직하지 않은 도구 | 도구 설명에 숨은 지시가 있는지 확인합니다. 나중에 바뀐 도구는 승인이 필요합니다 | 켜짐 |
| 데이터 외부 전송 | AI가 신뢰할 수 없는 텍스트와 민감한 데이터를 모두 읽은 뒤에는 데이터를 밖으로 보내는 도구를 차단합니다 | 켜짐 |
| 비밀번호 외부 전송 | 키나 비밀번호를 밖으로 보내는 호출을 차단합니다 | 켜짐 |
| 로그 | 모든 호출을 기록하며, 나중에 로그가 바뀌면 알아낼 수 있습니다 | 켜짐 |
| 서명되지 않은 패키지 | 유효한 빌드 서명이 없는 서버 패키지에는 경고합니다. 거부하도록 설정할 수도 있습니다 | 경고 |
| 나만의 규칙 | 도구, 서버, 사용자, 내용별로 허용, 거부, 가리기, 승인 요청을 정합니다 | 꺼짐 |
| 샌드박스 | 서버가 컴퓨터의 나머지 부분에 접근하지 못하고 실행됩니다 | 꺼짐 |
| 한도 | 호출 횟수와 AI 모델 비용을 제한합니다 | 꺼짐 |
| 매우 긴 응답 | 정한 길이에서 잘라, 도구 하나가 AI의 컨텍스트를 다 채우지 못하게 합니다 | 꺼짐 |

**내장 규칙은 신중하지만, 다르게 표현된 공격은 많이 놓칩니다.** 자체 테스트에서 터키어 공격의 17%, 영어 공격의 12%를 잡았고 오탐은 없었습니다. AI가 웹 페이지, 이메일, 문서를 읽는다면 무료 로컬 모델 [injection-model](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/injection-model)도 설치하세요. 이 수치가 90%와 89%로 올라갑니다. 다만 문서나 도구 결과 속에 숨은 공격은 약 3분의 1을 놓치므로(자체 테스트 60건 중 40건 탐지) 위험한 도구의 승인 규칙은 유지하세요.

## 나만의 규칙 설정하기

`guardbee-proxy.yaml`을 편집하세요.

```yaml
version: 1
upstreams:
  github:
    command: npx
    args: ["-y", "@modelcontextprotocol/server-github"]
    env: { GITHUB_PERSONAL_ACCESS_TOKEN: "${GITHUB_TOKEN}" }

rules:                       # 처음 일치하는 규칙이 적용됨
  - match: { tool: "*__delete_*" }
    action: deny             # 거부
  - match: { label: destructive }
    action: approve          # 먼저 물어보기

audit:
  sink: file
  filePath: ./guardbee-audit.jsonl
```

사용하기 전에 파일을 확인하세요.

```bash
npx @guardbee/mcp-security-proxy validate --config guardbee-proxy.yaml
```

도구 이름은 `github__create_issue`처럼 서버 이름으로 시작합니다. 바로 쓸 수 있는 설정이 [examples/proxy](https://github.com/GuardBee/guardbee-mcp/tree/main/examples/proxy)에 있습니다: 최소, 엄격, KVKK, 코딩 에이전트, AI 모델 게이트웨이, Kubernetes. `profile: strict` 한 줄로 더 엄격한 기본값을 선택할 수 있습니다.

## MCP 외에도 사용하기

- **코딩 에이전트:** `guardbee-hook install --claude-code`는 MCP를 거치지 않는 에이전트 자체의 셸, 파일, 웹 도구에 같은 규칙을 적용합니다. Cursor, Codex, Gemini CLI, Windsurf도 지원합니다.
- **AI 모델:** 앱이 GuardBee를 거쳐 OpenAI, Anthropic 또는 로컬 모델을 호출할 수 있습니다. GuardBee는 개인정보를 가리고, 비용을 제한하고, 실제 API 키를 밖에 드러내지 않습니다.
- **팀:** 로그인, 사용자 그룹, 한도가 있는 공유 서버 하나를 운영하세요.
- **보고서:** 로그에서 서명된 보안 보고서를 만듭니다. 예를 들어 KVKK, GDPR, EU AI 법에 사용할 수 있습니다.

## 전체 문서

| 페이지 | 내용 |
|---|---|
| [규칙과 서버](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/gateway.md) | 여러 MCP 서버를 하나의 정책 뒤에 두고, 샌드박스에서 실행하고, 로그인하는 방법. |
| [탐지와 가리기](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/detection.md) | 무엇을 가리고 차단하는지, 선택 모델을 추가하는 방법. |
| [기본값과 강화](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/security.md) | 기본값의 동작, 더 엄격하게 만드는 방법, 게이트웨이가 우회될 수 있는 경우, 무언가 중단되었을 때의 동작. |
| [공유 서버(HTTP)](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/http.md) | 팀을 위한 게이트웨이 운영: 로그인, 한도, 여러 인스턴스, Kubernetes, MCP 버전. |
| [AI 모델과 에이전트 게이트웨이](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/llm-gateway.md) | OpenAI, Anthropic, 로컬 모델로 가는 요청과 에이전트 간 호출(A2A)을 보호합니다. |
| [코딩 에이전트 훅](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/hooks.md) | Claude Code, Cursor, Codex, Gemini CLI, Windsurf의 셸, 파일, 웹 도구에 같은 규칙을 적용합니다. |
| [보고서와 모니터링](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/reports.md) | 서명된 보안 보고서, AI 자재 명세서, OpenTelemetry. |

어디에서 무엇이 작동하는지는 [기능 표](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/capability-matrix.md)에 있습니다.

## 명령

| 명령 | 하는 일 |
|---|---|
| `guardbee-proxy init` | MCP 서버를 GuardBee 뒤로 옮깁니다 |
| `guardbee-proxy init --undo` | 다시 되돌립니다 |
| `guardbee-proxy --config <file>` | 게이트웨이를 시작합니다 |
| `guardbee-proxy validate` | 아무것도 시작하지 않고 설정을 확인합니다 |
| `guardbee-proxy pins list`, `pins approve` | 바뀐 도구를 보여 주고 승인합니다 |
| `guardbee-proxy verify-audit <log>` | 로그가 변경되지 않았는지 확인합니다 |
| `guardbee-proxy report <log>` | 보안 보고서를 만듭니다 |
| `guardbee-proxy provenance` | 서버 패키지의 서명을 확인합니다 |
| `guardbee-proxy aibom` | AI 서버, 도구, 모델을 CycloneDX 형식으로 나열합니다 |

`npm install -g @guardbee/mcp-security-proxy`로 이 명령들을 설치합니다. `npx`를 쓸 때는 `guardbee-proxy` 대신 `npx @guardbee/mcp-security-proxy`를 쓰세요.

## 한계

- 통과하는 것만 보호합니다. 나중에 GuardBee와 나란히 앱에 추가한 서버는 보호되지 않습니다. [mcp-config-auditor](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor)가 그런 서버를 찾아 줍니다.
- 사람 이름은 [ner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ner)를 추가해야만 가려집니다.
- 모든 것을 잡는 필터는 없습니다. MCP 서버의 권한도 가능한 한 적게 주세요.

## 도움말과 라이선스

잘못된 결과나 빠진 검사를 발견하셨나요? [이슈를 열거나](https://github.com/GuardBee/guardbee-mcp/issues) [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions)에서 질문하세요. 취약점 신고는 [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md)를, 코드 작업은 [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md)를 참고하세요.

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-proxy/LICENSE) © GuardBee
