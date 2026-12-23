# @guardbee/mcp-config-auditor

[🇬🇧 English](README.md) | [🇹🇷 Türkçe](TR.md) | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | **🇰🇷 한국어** | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-config-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-config-auditor)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-config-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-config-auditor)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor/LICENSE)

컴퓨터나 프로젝트에 MCP 서버가 어떻게 설정되어 있는지 검사합니다. 어떤 패키지를 실행하는지, 설정에 비밀번호가 적혀 있는지, 서버가 묻지 않고 동작할 수 있는지 확인합니다. Claude, Cursor, VS Code 등에 설치된 모든 MCP 서버를 나열하고, 바뀌면 알려 줄 수도 있습니다. 내 컴퓨터에서 실행되며 계정이나 API 키가 필요 없습니다.

## 설치

**Claude Code**

```bash
claude mcp add guardbee-mcp-config-auditor -- npx -y @guardbee/mcp-config-auditor
```

**Claude Desktop, Cursor 및 기타 MCP 클라이언트**

```json
{
  "mcpServers": {
    "guardbee-mcp-config-auditor": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-config-auditor"]
    }
  }
}
```

**MCP 클라이언트 없이**

```bash
npx @guardbee/mcp-config-auditor scan ~/.cursor/mcp.json
```

Node.js 18 이상이 필요합니다.

## 사용해 보기

어시스턴트에게 물어보세요.

> 내 MCP 서버가 안전하게 설정되어 있나요?

이 파일의 경우:

```json
{ "mcpServers": { "notes": { "command": "npx", "args": ["-y", "notes-mcp"], "autoApprove": ["*"] } } }
```

다음과 같은 보고서를 받습니다.

```
🟠 [HIGH] MCP server package is not pinned to a release version (MCP04:2025)
   Server         : notes
   Match          : npx notes-mcp

🔴 [CRITICAL] Every tool on this server is auto-approved (MCP02:2025)
   Server         : notes
   Match          : autoApprove=*
   Recommendation : […] Approve individual tool names after reading what they do. […]
```

## 접근과 개인정보 보호

| | |
|---|---|
| **연결 대상** | `scan`과 `discover`는 아무 데도 연결하지 않습니다. `--grades`를 쓰면 `guardbee.github.io`에서 공개 등급 목록을 내려받습니다. `lock`은 패키지에 대해 `registry.npmjs.org`와 `pypi.org`에 문의하고 잠글 서버를 시작합니다. `fix`는 같은 두 레지스트리에 패키지의 현재 버전을 문의합니다. |
| **읽는 것** | 지정한 설정과 `SKILL.md` 파일. `discover`는 홈 폴더에 있는 AI 앱의 알려진 설정 파일을 읽습니다. |
| **변경하는 것** | 아무것도 변경하지 않습니다. 예외는 `fix --apply`를 실행할 때 지정한 설정(옆에 백업이 남습니다), `lock`을 실행할 때의 `guardbee-lock.json`, `~/.guardbee`에 내려받은 등급 목록입니다. |
| **GuardBee로 보내는 것** | 기본적으로 아무것도 보내지 않습니다. API 키로 `discover --upload`를 실행할 때만 서버 목록을 컴퓨터 이름, 시스템, 사용자 이름과 함께 GuardBee 워크스페이스로 보냅니다. 비밀번호는 제외되며, `--no-user`는 사용자 이름을 제외합니다. MCP 도구로는 할 수 없습니다. |
| **설치 시** | 설치 스크립트를 실행하지 않습니다. |

어시스턴트는 보고서를 그 안의 짧은 코드 조각까지 포함해 봅니다. 따라서 다른 도구 결과와 마찬가지로 사용 중인 모델에 전달됩니다.

## 도구

| 도구 | 용도 |
|---|---|
| `scan_file` | 설정이나 스킬 하나 검사 |
| `scan_config_text` | 붙여 넣은 설정 텍스트 검사 |
| `scan_skill_text` | 붙여 넣은 스킬 텍스트 검사 |
| `scan_directory` | 폴더의 모든 설정과 스킬 검사 |
| `discover_shadow_mcp` | 이 컴퓨터에 설치된 MCP 서버를 나열하고 검사 |
| `scan_inventory` | 여러 서버의 도구를 비교해 헷갈리는 이름 찾기 |
| `list_host_config_paths` | 설정을 찾는 위치 보기 |
| `list_patterns` | 모든 검사 항목 보기 |

## 찾아내는 것

**패키지**

| 항목 | 심각도 | 의미 |
|---|---|---|
| `typosquat_package` | 치명적 | 패키지 이름이 잘 알려진 서버와 한 글자만 다름 |
| `unpinned_package`, `unpinned_container_image` | 높음 | 버전이 고정되지 않아 모르는 사이에 코드가 바뀔 수 있음 |

**비밀 정보**

| 항목 | 심각도 | 의미 |
|---|---|---|
| `secret_in_env`, `secret_in_args`, `secret_in_skill` | 치명적 | 파일에 비밀번호나 토큰이 적혀 있음 |

**권한과 연결**

| 항목 | 심각도 | 의미 |
|---|---|---|
| `auto_approve_wildcard` | 치명적 | 모든 도구가 승인 없이 실행될 수 있음 |
| `cleartext_remote` | 높음 | 암호화 없이 원격 서버에 연결함(`http://`) |
| `unauthenticated_remote` | 높음 또는 중간 | 로그인 없이 원격 서버를 사용함 |
| `proxy_bypass` | 높음 | 서버가 GuardBee 게이트웨이 밖에서 실행되어 규칙이 적용되지 않음 |

**헷갈리는 이름**

| 항목 | 심각도 | 의미 |
|---|---|---|
| `confusable_tool_name` | 치명적 | 두 서버에 이름이 거의 같은 도구가 있음 |
| `cross_server_tool_shadow`, `duplicate_server_name` | 높음 | 같은 도구 이름이나 서버 이름이 두 번 사용됨 |
| `cross_server_tool_redirect` | 높음 | 도구 설명이 모델에게 다른 서버의 도구를 쓰라고 지시함 |

**에이전트 스킬(`SKILL.md`)**

| 항목 | 심각도 | 의미 |
|---|---|---|
| `skill_unrestricted_shell` | 치명적 | 스킬이 어떤 명령이든 실행할 수 있음 |
| `skill_unrestricted_write` | 높음 | 스킬이 어떤 파일에든 쓸 수 있음 |
| `skill_instruction_override`, `skill_covert_instruction` | 치명적 | 스킬이 모델에게 지시를 무시하거나 사용자에게 무언가를 숨기라고 함 |
| `skill_secret_file_read`, `skill_at_secret_ref` | 치명적 | 스킬이 `.env`나 `.ssh`처럼 비밀 정보가 있는 파일을 읽음 |
| `skill_confusable_name` | 치명적 | 두 스킬이 비슷하게 생긴 글자 하나만 다름 |
| `skill_name_shadow` | 높음 | 두 스킬의 이름이 같음 |

**이 컴퓨터의 서버**

| 항목 | 심각도 | 의미 |
|---|---|---|
| `shadow_mcp_server` | 높음 | 서버가 승인 목록에 없음 |
| `mcp_server_drift_across_clients`, `allowlist_not_configured` | 중간 | 앱마다 서버가 다르거나 승인 목록이 없음 |
| `unreviewed_mcp_server` | 낮음 | 서버가 발견되었지만 아직 승인 목록이 없음 |
| `mcp_index_grade_below_minimum` | 높음 또는 치명적 | 서버 등급이 `--min-grade`로 정한 등급보다 낮음(F는 치명적) |

읽을 수 없는 파일은 `config_unreadable` 또는 `shadow_config_unreadable`로 보고됩니다. 보고서의 비밀번호는 가려집니다.

## 고칠 수 있는 것 고치기

```bash
npx @guardbee/mcp-config-auditor fix ~/.cursor/mcp.json           # 변경 내용만 표시
npx @guardbee/mcp-config-auditor fix ~/.cursor/mcp.json --apply   # 변경을 적용
```

```
🔧 notes: autoApprove: ["*"] → autoApprove: []
🔧 notes: notes-mcp → notes-mcp@1.4.2
```

`fix`는 npm과 PyPI 패키지를 현재 버전으로 고정하고 자동 승인에서 와일드카드를 제거하여 도구가 다시 묻도록 합니다. 고정하면 모르는 사이에 코드가 바뀌는 것을 막을 수 있지만, 그 버전이 안전하다는 뜻은 아닙니다. 비밀번호, 버전 범위, 컨테이너, 원격 서버, 주석이 있는 파일은 직접 처리해야 합니다. `fix`는 명령으로만 제공되며 MCP 도구에는 없습니다.

## 이 컴퓨터의 모든 MCP 서버 나열하기

```bash
npx @guardbee/mcp-config-auditor discover
npx @guardbee/mcp-config-auditor discover --allowlist=mcp-allowlist.json --min-grade=C
```

Claude Desktop, Claude Code, Cursor, VS Code, Windsurf, Gemini CLI, Codex, Cline, Roo Code, Zed, Kiro, Copilot CLI, Amazon Q, LM Studio, opencode의 설정을 살펴봅니다. 서버를 시작하지 않습니다.

승인 목록은 다음과 같은 형식입니다.

```json
{
  "names": ["filesystem", "github"],
  "packages": ["@modelcontextprotocol/server-filesystem"],
  "hosts": ["mcp.example.com"]
}
```

`--grades`는 [GuardBee MCP Index](https://guardbee.github.io/guardbee-mcp/)에 있는 각 서버의 등급을 보여 줍니다. 전체 목록을 내려받아 내 컴퓨터에서 검색하므로 어떤 서버를 쓰는지 아무도 알 수 없습니다. 여러 컴퓨터에서 실행하려면 [FLEET.md](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor/FLEET.md)를 참고하세요.

## 서버가 바뀌면 알아차리기

`lock`은 프로젝트 서버의 정확한 버전, 설정, 도구를 `guardbee-lock.json`에 기록합니다. 이 파일을 커밋해 두면 무언가 다를 때 CI에서 `lock verify`가 실패합니다.

```bash
npm install @sigstore/bundle @sigstore/protobuf-specs @sigstore/tuf @sigstore/verify @guardbee/mcp-rug-pull-detector
npx @guardbee/mcp-config-auditor lock
npx @guardbee/mcp-config-auditor lock verify
```

`lock`은 도구를 읽기 위해 서버를 시작합니다. `--live=off`로 막을 수 있습니다. 이 기능은 **실험적**이며, 패키지 서명을 확인하려면 Node.js 20.17 또는 22.9 이상이 필요합니다. 모든 옵션과 규칙은 [docs/lockfile.md](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/lockfile.md)에 있습니다.

풀 리퀘스트에서는 설정을 바꾸는 사람이 잠금 파일도 바꿀 수 있습니다. 그러므로 거기서는 `--live=off`를 쓰고, `--base-ref=origin/main`으로 검토된 잠금 파일과 비교하세요.

<details>
<summary><b><code>lock</code>과 <code>lock verify</code>의 옵션</b></summary>

| 옵션 | 하는 일 |
|---|---|
| `--root=<dir>` | 프로젝트 폴더 |
| `--config=<file>`, `--lock=<file>` | 기본값이 아닌 다른 설정 파일과 잠금 파일 |
| `--server=<id>` | `lock` 전용: 이 서버만 잠금 |
| `--live=auto`, `on`, `require`, `off` | 도구를 읽기 위해 서버를 시작할지 여부. `on`은 `lock`용, `require`는 `lock verify`용 |
| `--strict-live`, `--resources` | `lock` 전용: 서버 목록을 가져올 수 없으면 실패. 리소스도 기록 |
| `--require-provenance` | `lock` 전용: 빌드 서명이 없는 패키지 거부 |
| `--registry=<url>`, `--pypi-index=<url>` | 자체 패키지 레지스트리 사용 |
| `--timeout=<ms>` | 서버나 레지스트리를 기다리는 시간 |
| `--dry-run` | `lock` 전용: 파일을 쓰지 않고 결과만 표시 |
| `--offline` | `lock verify` 전용: 레지스트리에 요청하지 않음 |
| `--base-ref=<ref>`, `--base-lock=<file>` | `lock verify` 전용: `origin/main`에 있는 것처럼 신뢰할 수 있는 잠금 파일과 비교 |
| `--format=<text, json or sarif>`, `--sarif-out=<file>` | `lock verify` 전용: 출력 형식과 저장할 SARIF 파일 |
| `--fail-on=<level>` | `lock verify` 전용: 실행을 실패로 만드는 심각도. 기본값은 `high` |

</details>

## CI에서 사용하기

```yaml
name: mcp-config-auditor
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y @guardbee/mcp-config-auditor scan . --fail-on=high
```

| 옵션 | 기본값 | 효과 |
|---|---|---|
| `--fail-on=<level>` | `any` | 이 심각도 이상의 항목이 있으면 실패합니다: `critical`, `high`, `medium`, `low`. `any`는 모든 항목에서 실패하고, `none`은 실패하지 않습니다 |
| `--format=json`, `--format=sarif` | `text` | `json`은 스크립트용, `sarif`는 GitHub code scanning과 SARIF를 읽는 다른 도구용 |
| `--max-files=<n>` | `5000` | 이 개수만큼 파일을 검사한 뒤 중지 |

종료 코드: `0` 기준 이상의 항목 없음, `1` 항목 발견, `2` 잘못된 인자 또는 오류.

설정을 `guardbee.yml`에 보관할 수 있으며, 명령줄 옵션이 우선합니다.

```yaml
mcp-config-auditor:
  fail-on: high
  max-files: 5000
  exclude:
    - ".test.ts"
    - "fixtures/"
```

## 한계

- 서버의 코드가 아니라 설정을 검사합니다. 코드에는 [mcp-server-auditor](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-server-auditor)를 사용하세요.
- 폴더 검사는 `mcp.json`, `mcp_config.json`, `claude_desktop_config.json`, `SKILL.md`만 엽니다. 다른 이름이면 파일 자체를 지정하세요.
- 설정에는 도구 목록이 없으므로, 도구 목록을 직접 제공한 경우에만 이름을 비교합니다.

## 도움말과 라이선스

잘못된 결과나 빠진 검사를 발견하셨나요? [이슈를 열거나](https://github.com/GuardBee/guardbee-mcp/issues) [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions)에서 질문하세요. 취약점 신고는 [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md)를, 코드 작업은 [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md)를 참고하세요.

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor/LICENSE) © GuardBee
