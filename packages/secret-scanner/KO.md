# @guardbee/mcp-secret-scanner

[🇬🇧 English](README.md) | [🇹🇷 Türkçe](TR.md) | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | **🇰🇷 한국어** | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-secret-scanner.svg)](https://www.npmjs.com/package/@guardbee/mcp-secret-scanner)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-secret-scanner.svg)](https://www.npmjs.com/package/@guardbee/mcp-secret-scanner)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/secret-scanner/LICENSE)

파일, Git 기록, 코딩 에이전트가 컴퓨터에 보관하는 채팅 로그에 남아 있는 API 키, 비밀번호, 개인 키를 찾습니다. 모든 보고서에서 값이 가려집니다. 내 컴퓨터에서 실행되며 계정이나 API 키가 필요 없습니다.

## 설치

**Claude Code**

```bash
claude mcp add guardbee-secret-scanner -- npx -y @guardbee/mcp-secret-scanner
```

**Claude Desktop, Cursor 및 기타 MCP 클라이언트**

```json
{
  "mcpServers": {
    "guardbee-secret-scanner": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-secret-scanner"]
    }
  }
}
```

**MCP 클라이언트 없이**

```bash
npx @guardbee/mcp-secret-scanner scan .
```

Node.js 18 이상이 필요합니다.

## 사용해 보기

어시스턴트에게 물어보세요.

> Git 기록까지 포함해서 이 프로젝트에 비밀 정보가 있나요?

다음과 같은 보고서를 받습니다.

```
🔴 [CRITICAL] GitHub Personal Access Token
   File    : config.ts:1:23
   Match   : ghp_********************PZqZ
   Context : export const token = "ghp_********************PZqZ";
```

## 접근과 개인정보 보호

| | |
|---|---|
| **연결 대상** | CLI를 `--verify`로 실행하지 않는 한 아무 데도 연결하지 않습니다. 이 옵션은 찾은 각 키를 해당 제공업체에 한 번 보내 아직 작동하는지 묻습니다. 어시스턴트는 사용할 수 없습니다. |
| **읽는 것** | 지정한 파일, 폴더, Git 저장소. `scan_agent_history`는 요청할 때만 홈 폴더에 있는 Claude Code, Codex, Gemini CLI, Continue의 채팅 로그도 읽습니다. |
| **변경하는 것** | 아무것도 변경하지 않습니다. 예외는 `--write-baseline`을 쓸 때의 기준 파일(비밀 정보가 아니라 해시가 들어 있습니다)과 `install-hook`을 실행할 때의 Git 훅입니다. |
| **GuardBee로 보내는 것** | 아무것도 보내지 않습니다. 텔레메트리도 계정도 없습니다. |
| **설치 시** | 설치 스크립트를 실행하지 않습니다. |

어시스턴트는 가려진 보고서를 봅니다. 값의 처음 네 글자와 마지막 네 글자만 보이며 전체 값은 절대 보이지 않습니다.

## 도구

| 도구 | 용도 |
|---|---|
| `scan_text` | 붙여 넣은 텍스트 검사 |
| `scan_file` | 파일 하나 검사 |
| `scan_directory` | 폴더와 그 안의 모든 것 검사 |
| `scan_git` | 스테이징된 변경 사항 또는 지금까지 커밋된 모든 줄 검사 |
| `scan_agent_history` | 이 컴퓨터에 있는 코딩 에이전트의 채팅 로그 검사 |
| `list_patterns` | 알고 있는 모든 비밀 정보 유형 보기 |

## 찾아내는 것

다음을 포함한 78가지 비밀 정보:

| 유형 | 예 |
|---|---|
| 클라우드와 호스팅 | AWS, Google, Azure, DigitalOcean, Cloudflare, Vercel, Heroku, Fly.io |
| AI | OpenAI, Anthropic, Hugging Face, Groq, OpenRouter, Perplexity, Replicate |
| 코드와 패키지 | GitHub, GitLab, npm, PyPI, Docker Hub |
| 결제 | Stripe, Square, Shopify, iyzico, PayTR |
| 메시징 | Slack, Discord, Telegram, Twilio, SendGrid, Netgsm, İleti Merkezi |
| 데이터베이스 | 비밀번호가 포함된 PostgreSQL, MySQL, MongoDB, Redis 주소 |
| 키와 토큰 | 개인 키(RSA, EC, OpenSSH, PGP), JWT, Vault, 1Password |

제공업체를 모르더라도 `client_secret` 같은 이름으로 저장된 무작위처럼 보이는 값을 보고합니다(`high_entropy_secret`). 자리 표시자와 `${VAR}` 같은 참조는 무시합니다.

## 자주 하는 작업

```bash
# 앞으로 모든 커밋 검사: 이 저장소에 Git pre-commit 훅을 추가
npx @guardbee/mcp-secret-scanner install-hook
npx @guardbee/mcp-secret-scanner uninstall-hook

# 지금 커밋하려는 내용만 검사
npx @guardbee/mcp-secret-scanner scan --staged

# 모든 커밋 검사: 삭제한 키도 기록에는 남아 있음
npx @guardbee/mcp-secret-scanner scan . --history
npx @guardbee/mcp-secret-scanner scan . --history=main..HEAD

# 현재 항목을 받아들이고 이후에는 새 항목만 보고
npx @guardbee/mcp-secret-scanner scan . --write-baseline=.guardbee-secrets-baseline.json
npx @guardbee/mcp-secret-scanner scan . --baseline=.guardbee-secrets-baseline.json

# 코딩 에이전트의 채팅 로그 검사
npx @guardbee/mcp-secret-scanner scan --agent-history

# 키가 아직 작동하는지 각 제공업체에 묻고, 작동하는 키가 있을 때만 실패
npx @guardbee/mcp-secret-scanner scan . --verify --fail-on=live
```

`--verify`는 GitHub, GitLab, OpenAI, Anthropic, Slack, Stripe, Hugging Face, npm, SendGrid, Groq, OpenRouter, DigitalOcean을 지원합니다.

저장소에 Husky 등의 pre-commit 훅이 이미 있으면 `install-hook`은 그것을 건드리지 않고 추가할 줄을 보여 줍니다.

**실제 키를 찾았나요?** 먼저 제공업체에서 폐기하세요. 한 번이라도 커밋, 푸시되거나 채팅에 붙여 넣은 적이 있다면 파일에서 지우는 것만으로는 부족합니다.

## 나만의 패턴 추가하기

회사에서만 쓰는 형식을 JSON 파일에 적고 `--rules=secret-rules.json`으로 전달하거나 `guardbee.yml`에 지정하세요.

```json
[
  { "id": "acme_token", "name": "Acme token", "pattern": "ACME-[0-9]{8}", "severity": "critical", "allowlist": ["ACME-0{8}"] }
]
```

`id`와 `pattern`(JavaScript 정규식)은 필수입니다. `severity`는 지정하지 않으면 `high`이고, `allowlist`에는 무시할 패턴을 넣으며, `flags`에는 `i`, `m`, `s`, `u`를 쓸 수 있습니다. 파일에 오류가 있으면 검사가 오류와 함께 중단되므로, 잘못된 규칙이 문제없는 결과처럼 보이지 않습니다. 나만의 패턴은 명령줄에서만 작동하고 MCP 도구에서는 작동하지 않습니다.

## CI에서 사용하기

```yaml
name: secret-scanner
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0 # --history에 필요
      - run: npx -y @guardbee/mcp-secret-scanner scan . --history --fail-on=high
```

| 옵션 | 기본값 | 효과 |
|---|---|---|
| `--fail-on=<level>` | `any` | 이 심각도 이상의 항목이 있으면 실패합니다: `critical`, `high`, `medium`, `low`. `any`는 모든 항목에서 실패하고, `none`은 실패하지 않습니다 |
| `--format=json`, `--format=sarif` | `text` | `json`은 스크립트용, `sarif`는 GitHub code scanning과 SARIF를 읽는 다른 도구용 |
| `--max-files=<n>` | `5000` | 이 개수만큼 파일을 검사한 뒤 중지 |
| `--no-entropy` | 꺼짐 | 무작위처럼 보이는 값 검사 건너뛰기 |
| `--rules=<file.json>` | 없음 | 나만의 패턴도 찾기 |
| `--max-commits=<n>` | 전체 | `--history`가 거슬러 올라가는 범위 제한 |

종료 코드: `0` 기준 이상의 항목 없음, `1` 항목 발견, `2` 잘못된 인자 또는 오류.

설정을 `guardbee.yml`에 보관할 수 있으며, 명령줄 옵션이 우선합니다.

```yaml
secret-scanner:
  fail-on: high
  max-files: 5000
  rules: ./secret-rules.json # 나만의 패턴
  allowlist: # 무시할 값
    - "EXAMPLE_KEY"
  exclude:
    - ".test.ts"
    - "fixtures/"
```

## 한계

- 알 수 없는 형식이 평범한 이름으로 저장되어 있으면 놓칠 수 있습니다.
- 1 MB가 넘는 파일은 건너뜁니다. 단, `.jsonl`, `.ndjson`, `.ipynb`, `.log`는 한 줄씩 읽습니다.
- 개인정보가 아니라 자격 증명을 찾습니다. 문서와 개인정보에는 [document-scanner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/document-scanner)를 사용하세요.

## 도움말과 라이선스

잘못된 결과나 빠진 검사를 발견하셨나요? [이슈를 열거나](https://github.com/GuardBee/guardbee-mcp/issues) [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions)에서 질문하세요. 취약점 신고는 [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md)를, 코드 작업은 [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md)를 참고하세요.

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/secret-scanner/LICENSE) © GuardBee
