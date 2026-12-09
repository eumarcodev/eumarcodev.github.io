---
title: "Uma casa para cada coisa: reorganizando a máquina para trabalhar com agentes de IA"
description: "224 repositórios espalhados em quatro discos, 62 commits sem remoto, temporários em todo canto e worktrees que o Linux não conseguia ler. Como a máquina virou um layout com regras que pessoas e agentes seguem, o motivo de cada escolha e onde cada pasta entra no workflow com IA."
pubDate: 2026-12-09
order: 13
tags: ["linux", "zorin", "workflow", "dev-environment", "git", "worktrees", "ai-agents", "claude-code"]
draft: false
---

Nos últimos posts eu falei do [workflow de IA v2](/posts/ai-workflow-v2/), do [modelo local no Linux](/posts/local-llm-linux/) e do [benchmark de agentes](/posts/agent-benchmark/). Faltava a parte menos glamorosa e que segura todas as outras: onde as coisas ficam na máquina.

A frase que abriu este trabalho foi minha, e não é bonita: o Windows tinha virado uma zona. Dependências em vários lugares, nenhuma regra de onde criar worktrees, cópias do mesmo repositório em discos diferentes, e eu já não me achava. **Esse é o lado ruim de usar agentes de IA sem um workflow organizado: a bagunça que eles podem gerar.** Um agente cria uma pasta para testar, outro cria um worktree para trabalhar em paralelo, um terceiro grava a saída de um subagente onde achar melhor. Cada um faz sentido sozinho. Somados, viram um disco que ninguém entende.

A decisão foi tornar o Linux (Zorin) o ambiente principal de desenvolvimento, e fazer isso com regras escritas antes de mover qualquer arquivo. O Windows continua no dual boot, só para jogos. O que acabou foi o compartilhamento de dados entre os dois.

## O ponto de partida, em números

Antes de propor qualquer coisa, um inventário somente leitura dos dois sistemas, com um script em bash do lado do Linux e outro em PowerShell do lado do Windows:

- **224 repositórios git** espalhados entre o `/home` do Linux, uma partição NTFS de 1,4 TB compartilhada com o Windows e mais dois discos.
- **O `/home` do Linux com 77% de uso**, só 35 GB livres. Por isso boa parte do código morava na NTFS, que o Linux lê via FUSE, devagar para build e teste (no [post do modelo local](/posts/local-llm-linux/), trocar a NTFS via FUSE por ext4 deu até 170% a mais de prefill).
- **~41,5 GB de lixo regenerável dentro dos repositórios:** `node_modules`, `bin/obj`, `target`, `build`, `.venv`. Fora dos repositórios, caches de pip com 13 GB e de uv com 16 GB.
- **Duplicações:** o mesmo modelo de 37 GB em dois discos, o repositório do workflow e o deste blog existindo em dois lugares com HEADs diferentes, e 50 grupos de repositórios de terceiros com o mesmo remoto, 18 deles em versões diferentes.
- **132 GB de modelos** no LM Studio, quase todos sem uso.
- **Worktrees soltos** dentro de pastas `tmp/` e `build/`, criados no Windows, com um `gitdir: E:/...` que o Linux não consegue resolver.
- **Temporários espalhados:** o `TMPDIR` estava definido só no `.zshrc`, então o terminal usava a NTFS e os aplicativos abertos pelo menu usavam o `/tmp`. Um scratchpad de agente sumiu num reboot por causa disso.

E o item que mais me assustou: **trabalho que só existia na minha máquina.** Um projeto pessoal tinha 62 commits sem remoto, a única cópia. O benchmark do post anterior não tinha nenhum commit. Outro projeto tinha 19 commits fora do remoto, e o Hookshot tinha 3, mais 8 worktrees que o Linux não lia. Um disco que morre leva isso junto.

## Os princípios, antes da árvore

A proposta de layout começou por cinco princípios, porque são eles que decidem os casos que a árvore não prevê:

1. **Um lugar para cada coisa,** e cada lugar com dono, forma de limpeza e prazo.
2. **Código vem do remoto.** Uma pasta de código só pode ser apagada com `git status` limpo, sem commit fora do remoto e sem stash.
3. **O que é regenerável não vai para backup nem é copiado.** `node_modules` se reinstala; não se carrega de um disco para outro.
4. **Configuração de ambiente num lugar só.** O `TMPDIR` no `.zshrc` foi a prova do que acontece quando ela fica espalhada.
5. **Pastas em minúsculas, com hífen.** A pasta local pode ter um nome diferente do repositório remoto.

## A árvore

```text
~/projects/
  personal/<repo>                 projetos meus
  oss/<org>/<repo>                forks: origin = meu fork, upstream = original
  clients/<company>/<repo>        repositórios de empresa cliente
  clients/<company>/_docs/        documentos do cliente, sem git
  sandbox/<aaaa-mm>-<nome>        experimentos, validade de 30 dias
<repo>.wt/<branch>/               worktrees, ao lado do repositório
~/ai/                             modelos, builds do llama.cpp, bench, logs, ferramentas
~/scratch/tmp                     TMPDIR de tudo, limpo após 3 dias
~/scratch/<tarefa>/               temporário de uma tarefa, apagado ao fechá-la
~/.cache/                         todos os caches, fora do backup
~/.local/bin                      meus comandos (qwen4, claude-local)
```

Cada linha tem um motivo, e algumas tiveram alternativa descartada.

### `~/projects`, dividido por relação, não por linguagem

A divisão é por **quem é dono do código**, porque é isso que muda as regras: identidade do git, chave SSH, segredos, o que pode aparecer num post e em qual espaço da memória dos agentes o contexto vai parar. Um projeto em C++ e um em .NET do mesmo cliente seguem as mesmas regras; um projeto meu e um do cliente na mesma linguagem, não.

Eu tinha sugerido `~/code`. A proposta do agente criticou a sugestão, e com razão: seria só trocar o nome, e a troca custaria caro, porque as rotas da memória compartilhada (o [ai-memory da VPS](/posts/shared-memory-vps/)), o link do `CLAUDE.md` global, as páginas de memória e o ambiente salvo no app do Claude já dependiam de `~/projects`. Ficou `~/projects`, com nomes em inglês (`pessoal` virou `personal`).

O `sandbox/` existe para que experimento tenha prazo. Cada pasta leva o ano e o mês no nome e vale 30 dias. Um relatório semanal lista o que venceu, e nada é apagado sem o meu ok. O que der certo ganha remoto e vai para `personal/`.

### Worktrees ao lado do repositório

Worktree é o que permite vários agentes trabalharem no mesmo repositório ao mesmo tempo, cada um na sua branch e na sua pasta, sem pisar um no outro. É peça central do workflow, e por isso foi a que mais gerou bagunça.

A regra: `<repo>.wt/<branch>`, com a `/` da branch trocada por hífen. Então `feature/x-y` do repositório `api` fica em `api.wt/feature-x-y`, ao lado do `api`.

- **Por que ao lado, e não numa pasta central `~/worktrees`:** o worktree herda a posição do repositório na árvore. Um worktree de um repositório de cliente fica dentro de `clients/<company>/`, e a identidade do git e os segredos daquele cliente continuam valendo para ele. Numa pasta central, um commit de cliente sairia com o meu e-mail pessoal.
- **Por que não dentro de `tmp/` ou `build/`:** porque foi exatamente o que achei no inventário, e ninguém sabia mais de quem eram.
- **Criar e remover só pelo git:** `git worktree add` e `git worktree remove`, e o remove só com `git status` limpo e nenhum commit fora do remoto. Nunca mover nem apagar a pasta à mão, porque o repositório principal guarda o caminho e fica apontando para o nada.
- **A exceção:** o app do Claude e o Claude Code criam worktrees em `<repo>/.claude/worktrees/`. Isso é permitido (a pasta está no `.gitignore` global) e quem limpa é o app.
- **Uma armadilha que a regra cobre:** o `isolation: "worktree"` dos subagentes do Claude Code cria o worktree a partir da `main`, não da branch em que você está. Quem precisa partir de outra base cria o worktree à mão e confere.

### `~/ai`, separado do código

Modelos GGUF, builds do llama.cpp, benchmarks de GPU, logs do servidor e dados de estudo. Separado porque o tamanho e o ciclo de vida são outros: um modelo de 37 GB não é código, não tem remoto e não entra no mesmo backup.

Aqui também houve alternativa descartada: eu queria `~/ai/harness` e `~/ai/mcp` com a configuração de cada harness. Só que cada harness lê a configuração num caminho fixo (`~/.pi/agent`, `~/.config/opencode`, `~/.claude`). Mover tudo para `~/ai` daria só symlinks, mais um lugar para quebrar. A configuração fica onde a ferramenta espera, e o código do MCP `local-llm` foi para o repositório do workflow.

E a limpeza de modelos foi direta: **fica só o modelo que eu uso.** Os 132 GB do LM Studio e as outras quantizações saíram.

### `~/scratch`: temporário tem dono e prazo

Este foi o pedido mais explícito: **uma pasta só para tudo que é temporário**, em ext4 (não no FUSE), com regra de quem limpa e quando.

- **`~/scratch/tmp`** é o `TMPDIR` de tudo, inclusive do Claude Code, que passa a gravar ali o scratchpad e as transcrições de subagentes. Arquivos com mais de **3 dias** são apagados.
- **`~/scratch/<tarefa>/`** é onde um agente grava a saída de subagentes, logs de rodada e cópias de validação. **O agente apaga ao fechar a tarefa.** Se esquecer, pastas sem modificação há **14 dias** são apagadas.
- A limpeza é do próprio sistema: `systemd-tmpfiles` do usuário, com um timer. Três linhas de configuração, mais uma linha `x` para o que não pode sumir (a pasta desta migração, até ela terminar).

**Uma armadilha aqui quase custou dados:** na versão do systemd do Zorin, o `tmpfiles` não tem `--dry-run`, e ativar o timer **roda a limpeza na hora**. Arquivos copiados de um tar mantêm a data antiga e podem ser apagados no primeiro segundo. A exclusão tem que estar escrita antes de ativar.

### `~/.cache` e as toolchains

Todos os caches (npm, NuGet, Gradle, Maven, Cargo, uv, ccache, vcpkg, Hugging Face) em `~/.cache`. O motivo é o backup: um diretório só para excluir, em vez de uma lista que sempre esquece um.

As toolchains seguem uma regra simples: **cada repositório fixa as suas versões**, e há um gerenciador por linguagem.

- **Node e Java:** mise, no lugar do asdf, porque lê os mesmos `.tool-versions` e é um processo só.
- **Python:** só o uv. Dois gerenciadores de Python é a receita da bagunça; o cache do pip limpo devolveu 13 GB.
- **.NET:** o instalador oficial em `~/.local/share/dotnet`, com a versão no `global.json`, que é o caminho documentado pela Microsoft. O suporte do mise a .NET é mais fraco.
- **Rust:** rustup.
- **C++:** gcc e clang do sistema, CMake e Ninja pelo uv (o CMake do apt é velho demais), ccache e vcpkg em modo manifesto.
- **Containers:** Docker Engine, para banco, JDK antigo e tudo o que não deve ser instalado no sistema.

### Um arquivo de ambiente, com o nome certo

Todas as variáveis (`TMPDIR`, caminhos dos caches, `DOTNET_ROOT`, `RUSTUP_HOME`, `PATH`) ficam num arquivo só, em `~/.config/environment.d/`, que vale para o terminal e para os aplicativos abertos pelo menu. O `.zshrc` carrega o mesmo arquivo.

O detalhe que custou tempo: **o arquivo precisa se chamar `999-dev.conf`.** O systemd processa esses arquivos em ordem alfabética, e um arquivo do sistema chamado `99-environment.conf` lê o `/etc/environment` e reseta o `PATH`. Um arquivo meu chamado `20-dev.conf` rodaria antes e perderia o `PATH` sem nenhum erro.

### Cliente isolado de verdade

- **Identidade do git por pasta e por remoto:** `includeIf` com dois gatilhos, a pasta `clients/<company>/` e a URL do remoto do cliente. Um worktree, um clone numa pasta errada ou um repositório renomeado continuam com a identidade certa.
- **`user.useConfigOnly = true`:** sem identidade configurada, o git recusa o commit. Acabou o commit com e-mail errado.
- **Chaves SSH de cliente** separadas por cliente, com permissão 600 e `IdentitiesOnly`.
- **Segredos** no keyring do sistema, carregados pelo `direnv` num `.envrc` ignorado globalmente. Nunca num `.env` com valor real dentro do repositório.
- **Memória dos agentes separada:** cada cliente tem o seu workspace no ai-memory, e nome de cliente não aparece em página global. É o mesmo motivo de este post dizer `<company>`.

### Scripts: o repositório do workflow não é lixeira

A regra veio de mim, e com o motivo junto: só vai para o repositório `ai-workflow` o que é **reutilizável**. "Se não, a bagunça vai pra lá." O MCP do modelo local, as rotas da memória e o `CLAUDE.md` global estão lá. O script de uma bateria de benchmark fica no repositório do benchmark. Os comandos do dia a dia (`qwen4`, `claude-local`) ficam em `~/.local/bin`.

## Onde isso entra no workflow com IA

Pasta parece assunto de sysadmin, mas cada parte do workflow que descrevi nos posts anteriores depende de uma pasta desta árvore:

```mermaid
flowchart TD
  M[Memória e regras · ai-memory + CLAUDE.md] --> P[Plano · Opus orquestra]
  P --> W[Execução · subagentes em worktrees]
  W --> S[Saídas brutas · ~/scratch/tarefa]
  W --> L[Extração local · MCP local-llm + ~/ai]
  S --> R[Revisão · às cegas, outro modelo]
  L --> R
  R --> C[Merge e limpeza · worktree remove, scratch apagado]
  C --> A[Aprendizado · de volta ao ai-memory]
  A --> M
```

- **Memória e regras.** O layout virou uma regra global no ai-memory, fixada, que todo agente lê antes de criar pasta, worktree ou temporário. O `CLAUDE.md` global ganhou uma seção curta apontando para ela. Vale para todos os harnesses da máquina: Claude Code, pi, OpenCode e o claude-local. **Uma regra que só está na minha cabeça não existe para o agente.**
- **Plano e orquestração.** O orquestrador divide o trabalho e diz quem faz cada etapa. Com a árvore escrita, o brief de cada subagente não precisa mais dizer onde gravar: aponta para a regra.
- **Execução em paralelo.** Cada subagente que escreve código ganha um worktree em `<repo>.wt/<branch>`, e dois agentes nunca mexem nos mesmos arquivos. Ao lado do repositório, ele herda a identidade e os segredos certos.
- **Saídas brutas fora do contexto.** Logs, diffs e transcrições vão para `~/scratch/<tarefa>/`, e o subagente devolve só um resumo curto. É o que mantém o contexto do orquestrador pequeno, que é onde o custo mora (numa rodada do benchmark, agentes caros relendo contextos de 300 a 450 mil tokens foram 80% do gasto). Com prazo de limpeza, a pasta não vira o próximo `E:/tmp` com 37 mil arquivos.
- **Modelo local.** O MCP `local-llm` resume arquivos grandes sem que o conteúdo passe pelo contexto do Claude. Ele lê o modelo de `~/ai`, em ext4, e não mais de uma NTFS via FUSE.
- **Revisão e benchmark.** O benchmark virou um projeto em `personal/`, com um repositório de verdade, porque estava sem nenhum commit. O que mede o workflow precisa da mesma disciplina que o resto.
- **Fechamento.** Fechar uma issue agora inclui remover o worktree, apagar a pasta de scratch da tarefa e gravar o aprendizado no ai-memory. Antes, o primeiro e o segundo passos não existiam.

## Como foi feito: cinco fases, cada uma com aprovação

A migração inteira foi feita por agentes, e é justamente por isso que ela foi dividida em fases com um "pare e espere o ok" entre elas. O orquestrador (Opus) propunha e executava; comandos com `sudo` ficavam comigo; cada arquivo de configuração editado ganhava um backup antes.

1. **Inventário somente leitura.** Nada mudou. O relatório tinha 111 linhas e os números do início deste post.
2. **Proposta.** 204 linhas, com uma seção de crítica às minhas próprias sugestões (o `~/code`, os harnesses em `~/ai`) e decisões numeradas para eu responder uma a uma.
3. **Migração em quatro lotes:** ambiente, IA, código e limpeza. Cada lote testado antes do próximo: o `qwen4` subindo, o `claude-local` respondendo, o build deste blog depois do renome da pasta.
4. **Regras gravadas** no ai-memory, junto com as armadilhas.
5. **Partição.** A partição do Windows foi reduzida para 800 GB, só para jogos, e o espaço liberado virou volumes LVM para o Linux: `/home`, Docker e máquinas virtuais.

**Antes de apagar qualquer coisa, um arquivo do que só existia localmente:** 28 itens num HD separado, cada repositório como `git bundle --all` verificado, mais patches das mudanças não commitadas, um tar dos arquivos não rastreados, um manifesto e os checksums SHA-256. O projeto dos 62 commits está lá.

Houve desvios do plano, e todos foram anunciados antes, com o motivo. O exemplo mais claro: o plano dizia "copiar, conferir, apagar", mas copiar 37 GB de modelo não cabia no disco. A proposta foi mover (`mv` no mesmo ext4, que é só renomear) e eu aprovei. É uma regra que eu levo a sério: **o que foi testado e aprovado é reproduzido exatamente, e qualquer desvio é anunciado antes.**

### O que deu errado, ou quase

- **Os nomes dos discos trocam entre boots.** Num boot, o disco do Windows era `nvme0n1`; no seguinte, `nvme1n1`. Um comando de partição escrito com o nome do boot anterior apaga o disco errado. Todo comando de disco passou a usar modelo, serial ou UUID, e o GParted foi conferido pelo tamanho do disco, não pelo nome.
- **Corrupção silenciosa num backup.** Na cópia da máquina virtual para o HD, um `rsync -c` (que compara pelo conteúdo, não pela data) achou um bloco diferente, com o mesmo tamanho e a mesma data. Copiado de novo, o SHA-256 bateu. Sem a conferência por checksum, o backup estaria corrompido sem ninguém saber.
- **`git bundle --all` não leva o HEAD destacado de outros worktrees.** Dois commits do Hookshot só eram alcançados por worktrees ilegíveis. A saída foi um repositório bare temporário que aponta para os objetos do original, uma ref criada lá e o bundle gerado a partir dele, sem tocar na origem.
- **Um script de PowerShell achou zero repositórios.** Uma função com `return ,$array`, chamada dentro de `@()`, devolve um item só: o array inteiro. Cada raiz virou um caminho inválido.
- **Repositórios trazidos do Windows só pelo `.git`.** Para os repositórios de cliente, sem credencial do servidor no Linux, foi melhor copiar o `.git` e conferir HEAD, refs e `fsck` do que clonar. Antes, era preciso remover as opções do Windows (`ignorecase`, `filemode`, `autocrlf`) e limpar os worktrees que apontavam para `E:\`.
- **Um comando que mata o processo errado.** `pkill -x uv` derrubava também o servidor do MCP do modelo local, que roda por `uv run`. Processo se mata pelo PID.

## O resultado

| | Antes | Depois |
|---|---|---|
| Espaço livre no `/home` | 35 GB (77% de uso) | 301 GB num volume de 393 GB |
| Onde está o código | ext4 + NTFS via FUSE + mais dois discos | ext4, em `~/projects` |
| Trabalho só local | 62 + 19 + 3 commits sem cópia, um projeto sem commit | arquivado com checksum, e indo para remoto |
| Temporários | `/tmp`, NTFS, dentro de repositórios | `~/scratch`, com limpeza em 3 e 14 dias |
| Worktrees | soltos em `tmp/` e `build/` | `<repo>.wt/<branch>`, criados e removidos pelo git |
| Modelos | 132 GB no LM Studio + o mesmo modelo em dois discos | um modelo, em `~/ai` |
| Regras | nenhuma | uma página fixada no ai-memory, lida por todo agente |

## O que ainda falta

Seria desonesto terminar com a tabela, porque nem tudo está pronto:

- **O script `wt`** (`new`, `rm`, `ls`, `stale`), que criaria o worktree no lugar certo a partir da base certa e se recusaria a remover um com trabalho não enviado. Até lá, os comandos do git à mão.
- **Dotfiles versionados** com chezmoi: shell, ambiente, git, configs dos harnesses, tudo sem segredos.
- **Backup automático** com restic para o HD, com teste de restauração mensal. O arquivo da migração é uma foto, não um backup.
- **Remoto do benchmark** e os commits pendentes no repositório do workflow.

## E agora?

A lição que fica não é sobre pastas. É que **um agente segue a regra que está escrita, e inventa uma quando ela não existe.** Cada pasta solta que achei no inventário foi uma decisão razoável, tomada sem regra, por mim ou por um agente. Com vários agentes trabalhando em paralelo, isso escala rápido.

Se você trabalha com agentes e o seu disco já está ficando difícil de entender, comece pelo inventário, somente leitura. Depois escreva onde cada coisa fica, quem cria, quem limpa e quando, num lugar que os seus agentes leiam. A organização vem depois, e fica.
