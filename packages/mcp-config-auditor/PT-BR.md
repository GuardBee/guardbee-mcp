# @guardbee/mcp-config-auditor

[🇬🇧 English](README.md) | [🇹🇷 Türkçe](TR.md) | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | **🇧🇷 Português** | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-config-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-config-auditor)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-config-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-config-auditor)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor/LICENSE)

Verifica como os servidores MCP estão configurados no seu computador ou projeto: quais pacotes executam, se há senhas escritas na configuração e se um servidor pode agir sem perguntar a você. Também pode listar todos os servidores MCP instalados para Claude, Cursor, VS Code e outros aplicativos, e avisar quando um deles muda. Roda na sua máquina, sem conta nem chave de API.

## Instalação

**Claude Code**

```bash
claude mcp add guardbee-mcp-config-auditor -- npx -y @guardbee/mcp-config-auditor
```

**Claude Desktop, Cursor e outros clientes MCP**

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

**Sem um cliente MCP**

```bash
npx @guardbee/mcp-config-auditor scan ~/.cursor/mcp.json
```

Requer Node.js 18 ou superior.

## Experimente

Pergunte ao seu assistente:

> Meus servidores MCP estão configurados com segurança?

Para este arquivo:

```json
{ "mcpServers": { "notes": { "command": "npx", "args": ["-y", "notes-mcp"], "autoApprove": ["*"] } } }
```

Você recebe um relatório como este:

```
🟠 [HIGH] MCP server package is not pinned to a release version (MCP04:2025)
   Server         : notes
   Match          : npx notes-mcp

🔴 [CRITICAL] Every tool on this server is auto-approved (MCP02:2025)
   Server         : notes
   Match          : autoApprove=*
   Recommendation : […] Approve individual tool names after reading what they do. […]
```

## Acesso e privacidade

| | |
|---|---|
| **Conecta-se a** | Nada com `scan` e `discover`. Com `--grades`, baixa a lista pública de notas de `guardbee.github.io`. `lock` consulta `registry.npmjs.org` e `pypi.org` sobre seus pacotes e inicia os servidores que trava. `fix` pergunta aos mesmos dois registros a versão atual dos seus pacotes. |
| **Lê** | As configurações e os arquivos `SKILL.md` que você indicar. `discover` lê os arquivos de configuração conhecidos dos aplicativos de IA na sua pasta pessoal. |
| **Altera** | Nada, exceto a configuração que você indicar ao executar `fix --apply` (um backup fica ao lado), `guardbee-lock.json` quando você executa `lock` e a lista de notas baixada em `~/.guardbee`. |
| **Envia à GuardBee** | Nada por padrão. Só se você executar `discover --upload` com uma chave de API ele envia a lista de servidores ao seu espaço de trabalho no GuardBee, com o nome do computador, o sistema e o nome de usuário. As senhas ficam de fora, e `--no-user` deixa de fora o nome de usuário. As ferramentas MCP não podem fazer isso. |
| **Na instalação** | Não executa scripts de instalação. |

Seu assistente vê o relatório, incluindo os pequenos trechos de código nele, então eles chegam ao modelo que você usa, como qualquer outro resultado de ferramenta.

## Ferramentas

| Ferramenta | Use para |
|---|---|
| `scan_file` | Verificar uma configuração ou skill |
| `scan_config_text` | Verificar um texto de configuração que você colar |
| `scan_skill_text` | Verificar um texto de skill que você colar |
| `scan_directory` | Verificar todas as configurações e skills de uma pasta |
| `discover_shadow_mcp` | Listar os servidores MCP instalados neste computador e verificá-los |
| `scan_inventory` | Comparar as ferramentas de vários servidores em busca de nomes confusos |
| `list_host_config_paths` | Ver onde ele procura as configurações |
| `list_patterns` | Ver todas as verificações |

## O que ele encontra

**Pacotes**

| Achado | Gravidade | Significado |
|---|---|---|
| `typosquat_package` | Crítica | O nome do pacote difere em uma letra do de um servidor conhecido |
| `unpinned_package`, `unpinned_container_image` | Alta | Sem versão fixa, então o código pode mudar sem você perceber |

**Segredos**

| Achado | Gravidade | Significado |
|---|---|---|
| `secret_in_env`, `secret_in_args`, `secret_in_skill` | Crítica | Há uma senha ou token escrito no arquivo |

**Permissões e conexões**

| Achado | Gravidade | Significado |
|---|---|---|
| `auto_approve_wildcard` | Crítica | Qualquer ferramenta pode rodar sem a sua aprovação |
| `cleartext_remote` | Alta | Um servidor remoto é acessado sem criptografia (`http://`) |
| `unauthenticated_remote` | Alta ou média | Um servidor remoto é usado sem login |
| `proxy_bypass` | Alta | Um servidor roda ao lado do gateway do GuardBee, então as regras dele não se aplicam |

**Nomes confusos**

| Achado | Gravidade | Significado |
|---|---|---|
| `confusable_tool_name` | Crítica | Dois servidores têm ferramentas com nomes quase idênticos |
| `cross_server_tool_shadow`, `duplicate_server_name` | Alta | O mesmo nome de ferramenta ou servidor é usado duas vezes |
| `cross_server_tool_redirect` | Alta | A descrição de uma ferramenta manda o modelo usar a ferramenta de outro servidor |

**Skills de agentes (`SKILL.md`)**

| Achado | Gravidade | Significado |
|---|---|---|
| `skill_unrestricted_shell` | Crítica | O skill pode executar qualquer comando |
| `skill_unrestricted_write` | Alta | O skill pode gravar em qualquer arquivo |
| `skill_instruction_override`, `skill_covert_instruction` | Crítica | O skill manda o modelo ignorar as instruções dele ou esconder algo de você |
| `skill_secret_file_read`, `skill_at_secret_ref` | Crítica | O skill lê arquivos que guardam segredos, como `.env` ou `.ssh` |
| `skill_confusable_name` | Crítica | Dois skills diferem por uma letra de aparência parecida |
| `skill_name_shadow` | Alta | Dois skills têm o mesmo nome |

**Servidores neste computador**

| Achado | Gravidade | Significado |
|---|---|---|
| `shadow_mcp_server` | Alta | O servidor não está na sua lista de aprovados |
| `mcp_server_drift_across_clients`, `allowlist_not_configured` | Média | Um servidor difere entre aplicativos, ou não há lista de aprovados |
| `unreviewed_mcp_server` | Baixa | Um servidor foi encontrado e ainda não há lista de aprovados |
| `mcp_index_grade_below_minimum` | Alta ou crítica | A nota do servidor está abaixo da que você definiu com `--min-grade` (crítica para F) |

Um arquivo que não pode ser lido é informado como `config_unreadable` ou `shadow_config_unreadable`. As senhas são mascaradas no relatório.

## Corrija o que pode ser corrigido

```bash
npx @guardbee/mcp-config-auditor fix ~/.cursor/mcp.json           # só mostra as mudanças
npx @guardbee/mcp-config-auditor fix ~/.cursor/mcp.json --apply   # aplica as mudanças
```

```
🔧 notes: autoApprove: ["*"] → autoApprove: []
🔧 notes: notes-mcp → notes-mcp@1.4.2
```

`fix` fixa os pacotes npm e PyPI na versão atual e remove o curinga da aprovação automática, para que as ferramentas voltem a perguntar. Fixar a versão impede que o código mude sem você perceber; não significa que essa versão seja segura. Senhas, intervalos de versão, contêineres e servidores remotos ficam para você, assim como arquivos com comentários. `fix` é apenas um comando; não faz parte das ferramentas MCP.

## Liste todos os servidores MCP deste computador

```bash
npx @guardbee/mcp-config-auditor discover
npx @guardbee/mcp-config-auditor discover --allowlist=mcp-allowlist.json --min-grade=C
```

Ele procura nas configurações do Claude Desktop, Claude Code, Cursor, VS Code, Windsurf, Gemini CLI, Codex, Cline, Roo Code, Zed, Kiro, Copilot CLI, Amazon Q, LM Studio e opencode. Não inicia nenhum servidor.

A lista de aprovados tem este formato:

```json
{
  "names": ["filesystem", "github"],
  "packages": ["@modelcontextprotocol/server-filesystem"],
  "hosts": ["mcp.example.com"]
}
```

`--grades` mostra a nota de cada servidor no [GuardBee MCP Index](https://guardbee.github.io/guardbee-mcp/). A lista inteira é baixada e pesquisada no seu computador, então ninguém fica sabendo quais servidores você usa. Para rodar em muitos computadores, veja [FLEET.md](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor/FLEET.md).

## Perceba quando um servidor muda

`lock` registra a versão exata, os ajustes e as ferramentas dos servidores do seu projeto em `guardbee-lock.json`. Faça commit desse arquivo, e `lock verify` falhará na CI quando algo for diferente.

```bash
npm install @sigstore/bundle @sigstore/protobuf-specs @sigstore/tuf @sigstore/verify @guardbee/mcp-rug-pull-detector
npx @guardbee/mcp-config-auditor lock
npx @guardbee/mcp-config-auditor lock verify
```

`lock` inicia seus servidores para ler as ferramentas; `--live=off` impede isso. Este recurso é **experimental**, e verificar assinaturas de pacotes requer Node.js 20.17 ou 22.9 e posteriores. Todas as opções e regras estão em [docs/lockfile.md](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/lockfile.md).

Em um pull request, quem muda a configuração também pode mudar o arquivo de lock. Use `--live=off` ali, e `--base-ref=origin/main` para comparar com o lock já revisado.

<details>
<summary><b>Opções de <code>lock</code> e <code>lock verify</code></b></summary>

| Opção | O que faz |
|---|---|
| `--root=<dir>` | A pasta do projeto |
| `--config=<file>`, `--lock=<file>` | Arquivos de configuração e de lock diferentes dos habituais |
| `--server=<id>` | Só `lock`: trava apenas este servidor |
| `--live=auto`, `on`, `require`, `off` | Se os servidores são iniciados para ler suas ferramentas. `on` é para `lock`, `require` para `lock verify` |
| `--strict-live`, `--resources` | Só `lock`: falha quando um servidor não pode ser listado; registra também os recursos dele |
| `--require-provenance` | Só `lock`: recusa pacotes sem assinatura de build |
| `--registry=<url>`, `--pypi-index=<url>` | Usa o seu próprio registro de pacotes |
| `--timeout=<ms>` | Quanto tempo esperar por um servidor ou registro |
| `--dry-run` | Só `lock`: mostra o resultado sem gravar o arquivo |
| `--offline` | Só `lock verify`: não faz consultas aos registros |
| `--base-ref=<ref>`, `--base-lock=<file>` | Só `lock verify`: compara com um lock confiável, como o de `origin/main` |
| `--format=<text, json or sarif>`, `--sarif-out=<file>` | Só `lock verify`: formato de saída e um arquivo SARIF a gravar |
| `--fail-on=<level>` | Só `lock verify`: a gravidade que faz a execução falhar. O padrão é `high` |

</details>

## Use na CI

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

| Opção | Padrão | Efeito |
|---|---|---|
| `--fail-on=<level>` | `any` | Falha com achados desta gravidade ou acima: `critical`, `high`, `medium`, `low`. `any` falha com qualquer achado, `none` nunca falha |
| `--format=json`, `--format=sarif` | `text` | `json` para scripts, `sarif` para o code scanning do GitHub e outras ferramentas que leem SARIF |
| `--max-files=<n>` | `5000` | Para depois deste número de arquivos |

Códigos de saída: `0` nada no limite ou acima, `1` algo encontrado, `2` argumentos inválidos ou um erro.

Você pode guardar os ajustes em `guardbee.yml`; as opções da linha de comando têm prioridade:

```yaml
mcp-config-auditor:
  fail-on: high
  max-files: 5000
  exclude:
    - ".test.ts"
    - "fixtures/"
```

## Limitações

- Ele verifica a configuração, não o código do servidor. Para o código, use o [mcp-server-auditor](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-server-auditor).
- A verificação de uma pasta abre apenas `mcp.json`, `mcp_config.json`, `claude_desktop_config.json` e `SKILL.md`. Para outros nomes, indique o próprio arquivo.
- As configurações não listam ferramentas, então os nomes só são comparados em uma lista de ferramentas fornecida por você.

## Ajuda e licença

Encontrou um resultado errado ou falta uma verificação? [Abra uma issue](https://github.com/GuardBee/guardbee-mcp/issues) ou pergunte em [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions). Para relatar uma vulnerabilidade, veja [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md). Para trabalhar no código, veja [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md).

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor/LICENSE) © GuardBee
