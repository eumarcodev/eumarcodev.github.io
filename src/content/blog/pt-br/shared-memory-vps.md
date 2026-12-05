---
title: "Uma memória só para todos os agentes: ai-memory numa VPS com Tailscale"
description: "O primeiro passo do meu workflow com agentes de IA: tirar a memória de longo prazo do PC e pôr numa VPS de R$ 30/mês, acessível só pela tailnet, para qualquer máquina e qualquer agente lerem e escreverem o mesmo contexto. E a faxina na bagunça que apareceu quando juntei tudo num lugar só."
pubDate: 2026-12-05
order: 7
tags: ["ai", "workflow", "ai-memory", "claude-code", "copilot-cli", "tailscale", "vps", "self-hosting"]
draft: false
---

No [post do workflow v1](/posts/ai-workflow-v1/) eu contei que uso o [ai-memory](https://github.com/akitaonrails/ai-memory) como memória de longo prazo dos agentes. O que eu não contei é que essa memória morava num lugar só: o Windows do meu PC.

Enquanto eu trabalhava só ali, tudo bem. Mas eu quero trabalhar em vários ambientes e em várias máquinas. O mesmo PC tem um Zorin OS em dual boot, e eu vou começar a usar o meu notebook também. Dar boot no Zorin já significava um agente que não lembrava de nada. Com o notebook, seria a mesma coisa em mais uma máquina.

Então este é o primeiro passo para um workflow com agentes de IA que funciona em qualquer máquina: **uma memória só, sempre ligada, que eu acesso de qualquer lugar.**

## O que a conta Claude já leva junto (e o que não)

Antes de montar servidor, fui ver o que a própria conta já sincroniza. As conversas do claude.ai, os Projects, os artifacts, as sessões na nuvem do Claude Code e os conectores da conta vão junto. O resto fica no disco: a pasta `~/.claude` inteira (o `CLAUDE.md` global, settings, hooks, skills, plugins), os servidores MCP configurados, o histórico das sessões locais e o banco do ai-memory.

Isso dividiu o problema em dois. A configuração local se leva num repositório de dotfiles, que fica para outro post. A memória precisa de um servidor compartilhado, e é dele que este post trata.

## As opções

| Opção | Custo | Disponibilidade | Por que não / por que sim |
|---|---|---|---|
| Servidor no próprio PC + VPN | zero | só com aquele sistema ligado | servidor no Windows não existe quando dou boot no Zorin, e o notebook fica sem memória quando o PC desliga |
| Raspberry Pi 3 em casa | zero | boa | 1 GB de RAM, cartão SD frágil para SQLite, depende da energia e da internet de casa |
| Sincronizar a pasta do wiki por git | zero | local | leva só as páginas, não as sessões; conflitos; precisa reindexar |
| **VPS pequena + Tailscale** | ~R$ 30/mês | sempre ligada, de qualquer lugar | dados num servidor de terceiros e mais um servidor para cuidar |

Fiquei com a última. Uma VPS KVM 1 da [Hostinger](https://www.hostinger.com.br/): 1 vCPU, 4 GB de RAM, 50 GB de NVMe, R$ 29,99/mês pagos por 24 meses (R$ 719,76 no total). A renovação é a R$ 59,99/mês, então desliguei a renovação automática: no vencimento eu reavalio, e trocar de provedor é um `backup` e um `restore`.

Para quem quiser dimensionar a sua: só o ai-memory pede pouco. 1 vCPU basta, 1 GB de RAM é apertado (o servidor usa uns 530 MB com o modelo local de embeddings), 2 GB fica confortável, e 20 GB de disco sobram.

## A arquitetura

```mermaid
flowchart TB
  subgraph PC["Meu PC, dual boot"]
    W["Windows 11<br/>Claude Code · Copilot CLI<br/>ponte MCP + hooks + rotas"]
    Z["Zorin OS<br/>Claude Code<br/>ponte MCP + hooks + rotas"]
  end
  N["Notebook<br/>em breve"]
  TS(["Tailscale (WireGuard)"])
  subgraph VPS["VPS Ubuntu · firewall só no Tailscale · SSH só por chave, sem root"]
    SERVE["tailscale serve<br/>HTTPS com certificado válido"]
    AIM["ai-memory serve<br/>só em 127.0.0.1 · systemd de usuário"]
    DB[("SQLite + wiki em Markdown<br/>+ embeddings locais")]
    BK["backup diário<br/>retenção de 14 dias"]
  end
  NET["Internet"]
  W --> TS
  Z --> TS
  N -.-> TS
  TS -->|"https://#lt;host#gt;.#lt;tailnet#gt;.ts.net + token"| SERVE
  SERVE --> AIM --> DB
  DB -.-> BK
  NET -. "IP público: nenhuma porta responde" .-x VPS
  style N stroke-dasharray: 5 5
```

Duas ideias seguram o desenho. **Nada fica exposto na internet:** o IP público da VPS não responde em nenhuma porta, e o único caminho é a tailnet, com HTTPS e token. E **cada sistema roda só o binário do ai-memory** (a ponte MCP e os hooks), sem servidor local.

## Como montei

Não foi tudo à mão, nem tudo pelo agente. Algumas partes eu fui fazendo, outras o Claude Code fez pelo SSH, com cada passo revisado por mim. E tem coisa que só humano faz: contratar a VPS, logar no Tailscale, aprovar máquina no painel e mexer em senha.

**A VPS e o acesso.** Contratei a VPS com Ubuntu LTS puro, sem painel, e com uma chave SSH em vez de senha, uma chave por máquina: se uma vazar, revogo só ela. Depois vieram as atualizações automáticas de segurança e um usuário sem root.

**A rede.** O Tailscale entrou pelo repositório apt oficial e assinado. Loguei, aprovei a VPS e o PC, e o `tailscale ping` deu 11–12 ms, com conexão direta. Só depois de testar o SSH pela tailnet é que fechei a porta pública: firewall negando tudo menos a interface do Tailscale, SSH sem senha e sem root. O teste final: pela tailnet entra, pelo IP público dá timeout.

**O servidor.** O ai-memory veio do tarball da release, com o sha256 conferido, e virou um serviço systemd de usuário que sobe no boot. Ele escuta só em `127.0.0.1`, e quem publica é o `tailscale serve`, com HTTPS e certificado válido. Do PC, conferi as três respostas que importam: `/healthz` dá 200, `/mcp` sem token dá 401, e o IP público não responde nada.

**A mudança.** Fiz um `ai-memory backup` no Windows (61 MB comprimidos), copiei pela tailnet, conferi o hash e restaurei na VPS. A restauração migrou o banco da versão antiga para a nova sozinha. Repeti o backup e o restore logo antes da virada, para não perder as sessões dos minutos intermediários. Aí desliguei o servidor do Windows e apontei a ponte MCP e os hooks do Claude Code e do Copilot CLI para a VPS. O token saiu do servidor direto para o comando e nunca passou pelo chat com o agente.

<details>
<summary>O passo a passo completo, para quem quiser replicar</summary>

1. VPS com Ubuntu LTS puro e chave SSH `ed25519` cadastrada na criação, uma chave por máquina.
2. Atalho no `~/.ssh/config` (`Host vps`, `IdentitiesOnly yes`).
3. Na VPS: `apt full-upgrade`, `unattended-upgrades`, fuso horário e um usuário não-root com sudo.
4. Tailscale pelo repositório apt oficial (não `curl | sh`), `tailscale up` e login pelo link.
5. Tailscale no PC com a mesma conta; `tailscale ping` para conferir a conexão direta.
6. Testar o SSH pela tailnet **antes** de fechar a porta pública.
7. UFW: `default deny incoming`, liberar só `tailscale0` e a porta UDP da conexão direta do Tailscale.
8. SSH: `PasswordAuthentication no`, `KbdInteractiveAuthentication no`, `PermitRootLogin no`.
9. Baixar o tarball da release do ai-memory e conferir o sha256.
10. `ai-memory init` (gera a configuração, a pasta de dados e o token de administrador).
11. Serviço systemd de usuário com `loginctl enable-linger`, sem diretivas de sandbox de serviço de sistema.
12. `serve --transport http --enable-web`, cookie seguro ligado, `bind` em `127.0.0.1` e o nome da máquina na tailnet em `allowed_hosts`.
13. MagicDNS e certificados HTTPS ligados no painel do Tailscale; `tailscale serve --bg --https=443` apontando para a porta local.
14. Validar: `/healthz` → 200, `/mcp` sem token → 401, IP público → nada.
15. `ai-memory backup` na máquina antiga, cópia pela tailnet, conferir o hash, `ai-memory restore --force` na VPS. Não usar `--with-config` entre sistemas diferentes.
16. Repetir backup e restore logo antes da virada.
17. Desligar o servidor local e rodar `ai-memory upgrade` (hooks antigos não mandam o cabeçalho que o servidor remoto exige).
18. `install-mcp` e `install-hooks` para cada agente, com `--server-url` e `--auth-token`.
19. Na configuração local, o mesmo endereço e um arquivo de token, para o CLI funcionar.
20. Reiniciar as sessões abertas. Depois de cada `ai-memory upgrade`, refazer o passo 18: o upgrade aponta os hooks de volta para localhost.
21. Backup diário por `systemd` timer, retenção de 14 dias.

</details>

## A bagunça

A parte que mais me marcou não foi a rede nem o servidor. Foi ver tudo junto num lugar só. Enquanto a memória vivia espalhada no dia a dia, eu não via o tamanho da bagunça. Quando ela apareceu inteira, tinha:

- **64 projetos, todos no workspace `default`**;
- uns **20 vazios**;
- **21 sessões avulsas** `scratch-…`, de quando abri o agente fora de qualquer repositório;
- **um workspace duplicado**.

Não dá para trabalhar em vários projetos ao mesmo tempo assim. A busca e o briefing de início de sessão misturam tudo, e o agente de um projeto recebe armadilha de outro.

A faxina virou quatro workspaces por tema:

- `pessoal`: meus repositórios e estudos;
- `game-streaming`: os repositórios de streaming de jogos com baixa latência (os do [Helios e Selene](/posts/helios-selene/) e companhia);
- um para **projetos privados**, separado dos públicos;
- `default`: só as preferências globais e as sessões fora de repositório.

O ai-memory tem os comandos para isso: `move-project`, `merge-project`, `rename-project` e `purge-project`. Todos aceitam o servidor rodando, mas são irreversíveis, então backup antes.

O detalhe que pega é que mover os dados não basta. A captura escolhe o workspace por configuração local, e sem ela tudo volta a cair em `default`. A saída foram **rotas** no `~/.ai-memory.toml` do usuário, sem mexer em nenhum repositório:

```toml
[routes.identity."github.com/<dono>/<repo>"]
route_workspace = "game-streaming"
route_project = "<repo>"

[routes.path."<pasta-dos-projetos-privados>"]
route_workspace = "<privados>"
route_project = "<projeto>"
```

Rota pela identidade do repositório vence rota por pasta; entre pastas, vence a mais longa; e um `.ai-memory.toml` dentro do repositório vence as duas. No fim, renomeei todos os projetos para o nome curto do repositório e corrigi os links entre páginas que quebraram no caminho.

Resultado: **de 64 projetos num workspace só para 28 projetos em 4 workspaces.**

## Os números

| Item | Valor |
|---|---|
| Dados migrados | 486 páginas (1.123 versões), 209 sessões, ~73 mil observações |
| Tamanho em disco | 370 MB de dados; backup comprimido ~61 MB |
| RAM do servidor | ~530 MB com embeddings locais; a VPS inteira usa ~790 MB de 3,9 GB |
| CPU em repouso | ~1–2% |
| Latência PC → VPS | ping de 11–12 ms (conexão direta do Tailscale) |
| Busca na memória via HTTPS | mediana de ~49 ms (5 medições, de 47 a 52 ms) |
| Organização | 64 projetos em 1 workspace → 28 projetos em 4 workspaces |
| Custo | R$ 29,99/mês por 24 meses; renovação a R$ 59,99/mês |

## O que deu errado

- **`curl | sh` bloqueado.** O modo automático do Claude Code barrou o instalador por script do Tailscale. Fui pelo repositório apt assinado.
- **O serviço não subia (`218/CAPABILITIES`).** Diretivas de sandbox como `ProtectSystem` e `PrivateTmp` só valem para serviço de sistema; num serviço de usuário, derrubam a unit. Saíram.
- **O servidor se recusou a subir depois do restore.** O backup trouxe um usuário web com senha, e o ai-memory não aceita senha por HTTP fora do localhost. Em vez de liberar HTTP inseguro, entrou HTTPS pelo `tailscale serve`, com cookie seguro.
- **O classificador de segurança barrou o agente** na hora de desligar o servidor do Windows (editar o registro e matar o processo). Rodei eu mesmo.
- **Rotas valem na hora.** Uma captura que chega antes do `move-project` cria um projeto vazio no destino, e o move falha. Ordem certa: mover primeiro, rotear depois.
- **`.ai-memory.toml` esquecidos dentro de repositórios** apontavam para os nomes antigos e venceriam as rotas novas. Depois de qualquer reorganização, procure e atualize.
- **Editar arquivo fora de repositório cria projeto fantasma,** porque o ai-memory atribui o evento pela pasta do arquivo. Apaguei os fantasmas.
- **Um erro de sintaxe no arquivo de rotas faz os hooks descartarem todas as capturas,** em silêncio. Agora o TOML é validado, e eu confiro que uma captura nova caiu no projeto certo.

## Valeu a pena?

Sim, e por dois motivos que andam juntos.

**É barato.** R$ 30 por mês e uma VPS pequena. Uma busca na memória leva uns 49 ms, o servidor usa meio giga de RAM e a CPU fica parada em 1–2%.

**E memória de agente é infraestrutura.** Ela guarda as regras, as armadilhas e as decisões de todos os meus projetos. Por isso ganhou o mesmo cuidado de qualquer servidor: rede fechada, HTTPS, token, backup diário, backup semanal do provedor e um plano para trocar de casa. Com tudo num lugar só, a bagunça ficou visível, e a organização por workspace é o que faz a busca e o briefing entregarem o contexto certo para cada projeto.

O que ainda está aberto:

- **As rotas são por máquina.** O `~/.ai-memory.toml` precisa existir no Zorin e no notebook, com os caminhos de cada um. O lugar certo é um repositório de dotfiles.
- **Repositório novo cai em `default`** até ganhar rota. Vira rotina: clonou, roteou.
- **Sessões fora de repositório** continuam criando `scratch-…`, que pedem faxina de tempos em tempos.
- **Ponto único de falha.** Se a VPS cair, os agentes funcionam, mas sem memória. E os backups ainda ficam na própria VPS; falta uma cópia fora dela.
- **Sem LLM no servidor.** A consolidação automática em segundo plano está desligada; quem consolida a memória são os próprios agentes, durante as sessões.
- **A tailnet é a fronteira.** Qualquer aparelho comprometido dentro dela alcança o servidor, então ela fica só com aparelhos meus.

## Próximos passos

1. Configurar o Zorin e o notebook: Tailscale, chave SSH própria, o binário e as rotas com os caminhos de cada um.
2. Um repositório de dotfiles para o `~/.claude` (sem segredos) e o `~/.ai-memory.toml`. Isso também ataca o item 7 da [crítica do workflow v1](/posts/ai-workflow-v1/#o-que-o-teammate-acha-que-falta): o workflow passa a ser versionado.
3. Uma cópia do backup fora da VPS.
4. Testar o mesmo fluxo com o Codex.

É o primeiro passo. Quando o notebook estiver configurado, conto como ficou o dia a dia com a mesma memória em três ambientes.
