# GuardBee MCP

[🇬🇧 English](README.md) | [🇹🇷 Türkçe](TR.md) | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | **🇧🇷 Português** | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![npm](https://img.shields.io/npm/v/@guardbee/mcp-security-proxy.svg?label=mcp-security-proxy)](https://www.npmjs.com/package/@guardbee/mcp-security-proxy)
[![CI](https://github.com/GuardBee/guardbee-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/GuardBee/guardbee-mcp/actions/workflows/ci.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/GuardBee/guardbee-mcp/badge)](https://scorecard.dev/viewer/?uri=github.com/GuardBee/guardbee-mcp)
[![Socket](https://socket.dev/api/badge/npm/package/@guardbee/mcp-security-proxy)](https://socket.dev/npm/package/@guardbee/mcp-security-proxy)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![GuardBee/guardbee-mcp MCP server](https://glama.ai/mcp/servers/GuardBee/guardbee-mcp/badges/score.svg)](https://glama.ai/mcp/servers/GuardBee/guardbee-mcp)

Ferramentas de segurança gratuitas e de código aberto para assistentes e agentes de IA. Elas ocultam dados pessoais e senhas antes que uma IA os veja, bloqueiam instruções escondidas e procuram problemas de segurança no seu código, pacotes e servidores MCP. Rodam no seu próprio computador.

MCP (Model Context Protocol) é a forma como aplicativos como Claude e Cursor se conectam a arquivos, bancos de dados e outras ferramentas.

![Um agente chama um CRM através do GuardBee: dados pessoais são mascarados, uma injeção de prompt é bloqueada e o envio de dados para fora depois de ler conteúdo não confiável e sensível é recusado](docs/demo.gif)

## Comece aqui

**Proteja o aplicativo de IA que você usa.** Este comando coloca seus servidores MCP atrás do GuardBee e antes faz um backup dos seus ajustes:

```bash
npx -y @guardbee/mcp-security-proxy@^1 init --client claude-desktop   # ou cursor, vscode, windsurf, …
```

Depois, reinicie o aplicativo. Acrescente `--dry-run` para ver as mudanças sem aplicá-las; `--undo` as desfaz.

**Verifique seu projeto.** Não é preciso configurar nada:

```bash
npx -y @guardbee/mcp-secret-scanner scan . --history      # chaves e senhas vazadas, também no histórico do Git
npx -y @guardbee/mcp-owasp-scan scan . --fail-on=high     # um servidor MCP em relação ao OWASP MCP Top 10
npx -y @guardbee/mcp-config-auditor discover              # os servidores MCP instalados neste computador
```

**Dê as verificações ao seu assistente**, e basta pedir:

```bash
claude mcp add guardbee-security-suite -- npx -y @guardbee/security-suite serve
```

Contêineres, Helm, IDEs, hooks para agentes de programação e CI estão em [INSTALL.md](INSTALL.md).

## Privacidade

- **Sem telemetria.** Os pacotes não enviam dados de uso ao GuardBee.
- **Não precisa de conta**, exceto nos três pacotes que trabalham com a sua conta GuardBee.
- **Sem scripts de instalação** nos pacotes do GuardBee. Os modelos locais opcionais usam `onnxruntime-node`, que tem um.
- A página de cada pacote informa a que ele se conecta, o que lê e o que altera.

## Pacotes

### Proteja uma IA em execução

| Pacote | O que faz ou verifica |
|---|---|
| [security-proxy](packages/security-proxy/PT-BR.md) | Fica entre o seu aplicativo de IA e os servidores MCP dele: oculta dados pessoais, bloqueia ataques e mantém um registro |
| [db-gateway](packages/db-gateway/PT-BR.md) | Permite que uma IA trabalhe com seu banco de dados sem ver tudo o que há nele |
| [injection-model](packages/injection-model/PT-BR.md) | Um pequeno modelo local que reconhece ataques à IA |
| [ner](packages/ner/PT-BR.md) | Encontra nomes em textos em turco, para que possam ser mascarados |

### Verifique muitas coisas de uma vez

| Pacote | O que faz ou verifica |
|---|---|
| [security-suite](packages/security-suite/PT-BR.md) | 31 verificações em uma só instalação |
| [owasp-scan](packages/owasp-scan/PT-BR.md) | Um servidor MCP em relação ao OWASP MCP Top 10 |

### Verifique seu código

| Pacote | O que faz ou verifica |
|---|---|
| [secret-scanner](packages/secret-scanner/PT-BR.md) | Chaves e senhas em arquivos e no histórico do Git |
| [ai-code-scanner](packages/ai-code-scanner/PT-BR.md) | Uso inseguro de modelos de IA no código |
| [agent-graph-auditor](packages/agent-graph-auditor/PT-BR.md) | Qual agente consegue alcançar qual ferramenta perigosa |
| [a2a-auditor](packages/a2a-auditor/PT-BR.md) | Agentes Agent2Agent (A2A) |
| [memory-poisoning-scanner](packages/memory-poisoning-scanner/PT-BR.md) | Memória de agentes que estranhos podem envenenar |
| [unbounded-consumption-auditor](packages/unbounded-consumption-auditor/PT-BR.md) | Código que pode gerar uma conta de IA enorme |
| [reverse-shield](packages/reverse-shield/PT-BR.md) | O que o seu aplicativo publicado revela |

### Verifique os servidores MCP que você escreve

| Pacote | O que faz ou verifica |
|---|---|
| [mcp-server-auditor](packages/mcp-server-auditor/PT-BR.md) | Código inseguro em um servidor MCP |
| [tool-poisoning-scanner](packages/tool-poisoning-scanner/PT-BR.md) | Descrições de ferramentas desonestas |
| [oauth-auditor](packages/oauth-auditor/PT-BR.md) | Erros de login e de token em um servidor MCP |
| [audit-gap-auditor](packages/audit-gap-auditor/PT-BR.md) | Registros ausentes ou inseguros em um servidor MCP |
| [context-oversharing-auditor](packages/context-oversharing-auditor/PT-BR.md) | Ferramentas que revelam demais |
| [elicitation-auditor](packages/elicitation-auditor/PT-BR.md) | Formas inseguras de pedir informações aos usuários |

### Verifique o que você instala

| Pacote | O que faz ou verifica |
|---|---|
| [mcp-config-auditor](packages/mcp-config-auditor/PT-BR.md) | Como seus servidores MCP estão configurados |
| [rug-pull-detector](packages/rug-pull-detector/PT-BR.md) | Servidores MCP que mudam depois da aprovação |
| [toxic-flow-auditor](packages/toxic-flow-auditor/PT-BR.md) | Ferramentas que podem ser combinadas para roubar dados |
| [dependency-auditor](packages/dependency-auditor/PT-BR.md) | Pacotes com falhas de segurança conhecidas |
| [slopsquat-scanner](packages/slopsquat-scanner/PT-BR.md) | Nomes de pacotes que não existem |
| [model-scanner](packages/model-scanner/PT-BR.md) | Arquivos de modelos de IA que podem executar código |

### Verifique documentos e prompts

| Pacote | O que faz ou verifica |
|---|---|
| [prompt-injection-scanner](packages/prompt-injection-scanner/PT-BR.md) | Instruções escondidas em documentos e páginas web |
| [prompt-leak-scanner](packages/prompt-leak-scanner/PT-BR.md) | Chaves e dados pessoais em prompts |
| [document-scanner](packages/document-scanner/PT-BR.md) | Dados pessoais em PDFs e imagens |
| [threat-rules](packages/threat-rules/PT-BR.md) | Textos em relação a ataques conhecidos contra agentes de IA |

### Verifique sites, domínios e servidores

| Pacote | O que faz ou verifica |
|---|---|
| [ssl-inspector](packages/ssl-inspector/PT-BR.md) | Certificados e ajustes de TLS |
| [dns-intelligence](packages/dns-intelligence/PT-BR.md) | Ajustes de DNS e e-mail |
| [vector-store-scanner](packages/vector-store-scanner/PT-BR.md) | Bancos de dados vetoriais abertos sem senha |
| [llm-redteam](packages/llm-redteam/PT-BR.md) | Se um chatbot pode ser enganado |

### Use sua conta GuardBee

| Pacote | O que faz ou verifica |
|---|---|
| [vulnerability-scanner](packages/vulnerability-scanner/PT-BR.md) | Seu site, com uma verificação do GuardBee |
| [compliance-checker](packages/compliance-checker/PT-BR.md) | KVKK, GDPR e CCPA |
| [security-engineer](packages/security-engineer/PT-BR.md) | Correções para achados do GuardBee |

### Acompanhe seu uso do Claude

| Pacote | O que faz ou verifica |
|---|---|
| [claude-usage-guard](packages/claude-usage-guard/PT-BR.md) | Para onde vai o seu limite do Claude e se algo mais o usa |
| [token-optimizer](packages/token-optimizer/PT-BR.md) | Por que o Claude Code usa tantos tokens e como reduzir isso |

### Para desenvolvedores

| Pacote | O que faz ou verifica |
|---|---|
| [guard-core](packages/guard-core/PT-BR.md) | As regras de detecção, como biblioteca |
| [telemetry](packages/telemetry/PT-BR.md) | Não é mais usado por nenhum pacote |

O que funciona com quais sistemas, linguagens e tipos de conexão está na [matriz de recursos](docs/capability-matrix.md).

## Como é o desempenho

Publicamos nossos dados de teste e resultados, inclusive onde outras ferramentas se saem melhor.

| Teste | O que foi medido | Resultado |
|---|---|---|
| [Dados pessoais em turco](packages/pii-bench) | Números de documento, cartão e telefone, IBAN, e-mail e mais | Encontra todos; 8.1% dos documentos limpos geram um alarme falso |
| [Nomes](packages/pii-bench) | Nomes turcos difíceis, com o modelo opcional | Pontuação F1 de 97.1 em 100 |
| [Instruções escondidas](packages/injection-bench) | Ataques detectados pelas regras embutidas | 17% em turco, 12% em inglês, sem alarmes falsos |
| [Instruções escondidas](packages/injection-bench) | Com o [modelo local](packages/injection-model/README.md) opcional | muitos alarmes falsos em textos curtos; não recomendado por enquanto |
| [Ataques ao MCP](packages/mcp-bench) | Descrições de ferramentas desonestas detectadas pelas regras | 33%. O `mcp-guardian` detecta 47%, com mais alarmes falsos |
| [Velocidade](packages/gateway-bench) | Tempo que o gateway acrescenta a uma chamada pequena | Cerca de 0.4 ms em um Apple M1 Max |

Nós mesmos fizemos esses testes e alguns são pequenos, então trate-os como uma comparação, não como uma promessa. Cada página explica seus limites.

Há também uma [lista de notas de segurança](https://guardbee.github.io/guardbee-mcp/) dos servidores do MCP Registry oficial.

## Mais

- [Exemplos](examples): ajustes prontos, configurações de clientes e arquivos de CI. [examples/demo](examples/demo) executa a demonstração mostrada acima.
- [Documentação do proxy](docs/proxy) e o [arquivo de lock](docs/lockfile.md) que percebe quando um servidor MCP muda
- [CHANGELOG.md](CHANGELOG.md) do projeto, e um `CHANGELOG.md` em cada pacote

## Ajuda

Pergunte em [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions) ou [abra uma issue](https://github.com/GuardBee/guardbee-mcp/issues). Relate problemas de segurança em particular, como descrito em [SECURITY.md](SECURITY.md).

## Desenvolvimento

```bash
pnpm install
pnpm build
pnpm test
```

Os pacotes ficam em `packages/` e usam workspaces do pnpm e Turborepo. Adicione um changeset (`pnpm changeset`) ao pull request que altera um pacote; a publicação é automática depois que o pull request de versão é mesclado. Veja [CONTRIBUTING.md](CONTRIBUTING.md).

Pacotes na versão 1.0 ou posterior seguem o [versionamento semântico](https://semver.org): comandos, nomes de ferramentas, ajustes e funções exportadas só quebram em uma nova versão principal. Novas verificações podem chegar em versões secundárias, então uma verificação pode informar mais do que antes. Pacotes 0.x podem mudar entre versões secundárias.

Os servidores aceitam as versões do MCP 2026-07-28 e 2025-11-25.

## Licença

[MIT](LICENSE)
