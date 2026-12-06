---
title: "O workflow virou repositório: Windows, Zorin e um backup fora da VPS"
description: "O segundo passo do meu workflow com agentes de IA: um repositório privado que monta o ambiente de qualquer máquina, o Zorin configurado a partir dele, e o backup da memória cifrado no Google Drive. Com os números, quem fez o quê e tudo que quebrou no caminho."
pubDate: 2026-12-05
order: 8
tags: ["ai", "workflow", "ai-memory", "claude-code", "dotfiles", "zorin", "rclone", "backup"]
draft: false
---

O [post anterior](/posts/shared-memory-vps/) terminou com uma lista de próximos passos. A memória dos agentes já morava numa VPS, mas cada máquina ainda precisava ser configurada à mão, o workflow não era versionado e os backups ficavam na própria VPS.

Este post fecha três desses itens: **um repositório que monta o ambiente**, **o Zorin configurado a partir dele** e **uma cópia do backup fora da VPS**. A ordem foi decisão minha: primeiro o repositório, porque ele é a base para refinar o workflow depois. O Codex, o notebook e os itens da [crítica do workflow v1](/posts/ai-workflow-v1/#o-que-o-teammate-acha-que-falta) ficaram para depois.

## O repositório ai-workflow

O objetivo é simples de dizer: **configurar qualquer ambiente a partir de um repositório só.** Ele é a fonte de verdade, e a pasta `~/.claude` e o arquivo de rotas do ai-memory apontam para ele.

O nome foi sugestão do agente: `ai-workflow`, porque combina com a série do blog e não fica preso a um harness. `claude-dotfiles` foi descartado justamente por isso, junto com `agent-dotfiles` e `agentic-setup`. O repositório é privado, e eu decidi que o post conta que ele existe e como foi montado, **mas não mostra o conteúdo**.

### Inventário primeiro, segredo fora

Antes de copiar qualquer coisa, um subagente Sonnet fez um inventário só de leitura da minha pasta de usuário: 9 chamadas, uns 72 mil tokens, dois minutos e meio. O que ele separou:

- **Entra:** o `CLAUDE.md` global, o settings sem o bloco de hooks, as minhas skills, a lista de plugins, as skills de outros agentes e as rotas do ai-memory.
- **Fica fora:** as skills geradas pelo próprio ai-memory, o cache, o histórico e 1,2 GB de sessões.
- **Segredos, listados só pelo caminho:** credenciais de duas contas Claude, chaves de sessão e tokens escritos direto nos arquivos de configuração dos clientes MCP.

Os hooks merecem nota: são 11 eventos, todos do ai-memory, com caminho absoluto e o endereço da VPS dentro. Não dá para versionar isso. Eles passaram a ser **gerados** na instalação, nunca copiados.

Três decisões saíram de perguntas do agente, e eu fiquei com a opção recomendada nas três: links simbólicos para o `CLAUDE.md` e as skills, com o settings montado pelo script; o endereço da VPS num arquivo local de cada máquina, fora do git, com só um exemplo no repositório; e o Copilot CLI entrando também.

### Quem montou

Um segundo subagente Sonnet escreveu os arquivos a partir de uma especificação fechada: 13 chamadas, uns 80 mil tokens, pouco mais de dois minutos, sem commit e sem escrever na minha pasta de usuário. O Opus, o agente principal, revisou e corrigiu. O verificador de segredos achou 5 itens: 4 eram hashes de commit num arquivo de lock, liberados numa lista de exceções, e o quinto era um caminho com o meu nome de usuário dentro de uma skill, trocado por `$HOME`.

A instalação no Windows criou 12 links simbólicos, montou o settings, gerou os hooks e configurou o MCP do Claude Code e do Copilot CLI. Rodar de novo dá 12 `skip`, e um modo de checagem acusa qualquer diferença entre o que está instalado e o que está no repositório. Depois de reiniciar o Claude Code, a captura continuou caindo no projeto certo.

### O que quebrou no Windows

- **Backup de skill virou skill.** A primeira versão do instalador guardava o original ao lado, como `<skill>.bak-<data>`, e o Claude Code carregou o backup como mais uma skill. Os backups foram para uma pasta própria, fora das pastas de skills.
- **`install-mcp --session-aware` só vale para o Claude Code** na versão 3.7.3 do ai-memory. Com o Copilot CLI, deu erro no meio da instalação. A segunda rodada completou.
- **A identidade padrão do git era uma sobra de pipeline.** Num repositório sem remote, recém-criado, o commit sairia com um nome e um e-mail que não eram meus. O agente achou, e eu pedi para corrigir: o padrão global saiu, e o git agora recusa commit sem identidade em vez de usar uma errada.
- **Um hook meu bloqueia `git add -A`.** O agente passou a adicionar os arquivos pelo nome.

## O Zorin, a partir do repositório

O Zorin é um dual boot no mesmo PC. Windows e Zorin nunca estão ligados ao mesmo tempo, e o Zorin estava praticamente zerado. É o problema do ovo e da galinha: o Claude Code de lá não tem memória até instalar o Tailscale, o ai-memory, o token e o MCP, e é justamente a memória que diz como instalar tudo isso.

A saída foi preparar tudo no Windows. O agente gerou uma chave SSH exclusiva do Zorin, autorizou na VPS, testou o login com ela e deixou um pacote de uso único no disco compartilhado entre os dois sistemas, junto com um prompt de bootstrap. Gerar a chave no próprio Zorin custaria dois reboots só para levar a chave pública até o Windows. Os projetos no Zorin ficam em `~/projects`, com o mesmo layout do Windows, e não no disco NTFS compartilhado, por causa de permissões e fim de linha no git.

No Zorin, foram 17 minutos do primeiro comando ao registro final.

**Eu** rodei tudo que pedia sudo (chaves apt, repositórios, `apt install`), fiz os logins do Tailscale e do `gh`, gerei a chave do GitHub e autorizei trocar o settings do Claude Code. **O Opus** conferiu as impressões digitais das chaves apt antes de instalar, instalou o ai-memory com o sha256 batendo em três fontes, conferiu o token por hash sem exibir o conteúdo, configurou MCP, hooks e git, e revisou o script. **O Sonnet** escreveu, a partir da especificação, o instalador em shell, as rotas com os caminhos do Linux e um verificador de segredos em Python: 9 chamadas, uns 69 mil tokens, 77 segundos. **O Haiku** não foi usado: as saídas eram pequenas e ficaram com o principal.

| Item | Valor |
|---|---|
| Sistema | Zorin OS 18.2, sobre Ubuntu noble |
| Versões | `gh` 2.106.1, Tailscale 1.106.4, ai-memory 3.7.3 (a mesma do servidor) |
| Servidor pela tailnet | `/healthz` 200, `/mcp` sem token 401 |
| Instalação | 12 links; reexecução com 12 `skip`; checagem limpa |
| Rotas | 30, das quais 25 por identidade do repositório, iguais às do Windows |
| Captura | sessão nova na pasta do repositório caiu no projeto certo, com 4 observações |
| Verificador de segredos | 55 arquivos, nenhum achado |

### O que quebrou no Zorin

- **O disco compartilhado já estava montado**, pelo fstab, num lugar diferente do que o prompt procurava.
- **O `gh auth login` quis subir a chave da VPS para o GitHub.** Ele só oferece gerar uma chave nova quando não acha nenhuma, e a chave da VPS já estava lá. A correção foi gerar antes uma chave só para o GitHub e fixá-la no config do SSH.
- **O hook de pre-commit chamava `pwsh`**, que não existe no Linux: todo commit ali falharia. Ganhou um port em Python, com uma regra a mais para caminhos de home do Linux.
- **O hook foi versionado no Windows sem bit de execução**, e o git no Linux simplesmente ignora hook assim. Um commit passou sem o verificador. O Opus tinha rodado a verificação à mão antes e depois, limpa, e o modo do arquivo foi corrigido no commit seguinte.
- **Captura antes das rotas.** Comandos rodados na pasta do repositório antes de o arquivo de rotas existir criaram um projeto órfão em `default`, com 14 observações. O agente apagou o projeto na VPS, primeiro em modo de simulação e depois de verdade, com o meu OK.
- **O instalador do Windows só percebia a falta do ai-memory ou do token depois de já ter criado os links.** O do Linux confere os dois antes de mudar qualquer coisa.
- **O `claude` de terminal estava com o login vencido.** O app desktop funcionava; o terminal precisa de um `/login`.

## O backup fora da VPS

A memória tinha backup diário, mas na própria VPS. Se a VPS sumisse, o backup ia junto. Quando chegou a hora de escolher o destino da cópia, eu perguntei ao agente: "poderia ser no meu Google Drive?"

Ficou assim: depois do backup diário, o [rclone](https://rclone.org/) na VPS envia os arquivos direto para o Drive, por um remote `crypt`, porque o backup tem todos os workspaces, inclusive o de projetos privados. Os nomes de arquivo e de pasta também são cifrados, e o acesso ao Drive usa o escopo `drive.file`: o rclone só enxerga o que ele mesmo criou. A alternativa descartada era o PC puxar o backup para uma pasta sincronizada do Drive, que dependeria do PC ligado e ficaria sem criptografia.

```mermaid
flowchart LR
  T["timer diário"] --> B["backup do ai-memory<br/>na VPS"]
  B -->|"só se der certo"| O["envio off-site<br/>rclone copy --immutable"]
  O --> C["remote crypt<br/>nomes e conteúdo cifrados"]
  C --> D[("Google Drive<br/>escopo drive.file")]
  O --> L["limpeza: mais de 15 dias<br/>vai para a lixeira do Drive"]
```

Algumas escolhas de propósito:

- **`copy`, nunca `sync`.** Um backup corrompido ou apagado na VPS não apaga nada no Drive. O `--immutable` impede sobrescrever um arquivo que já foi enviado.
- **A limpeza manda para a lixeira.** Pela própria `--help` do rclone, o Drive usa a lixeira por padrão, então o que passa de 15 dias ainda tem uma segunda chance.
- **O envio pendura no backup que já existia.** Um drop-in do systemd com `OnSuccess=` dispara o envio quando o backup termina bem, sem tocar na unit original.

Mudei duas coisas na proposta. A primeira: um **client_id próprio do Google**, porque o client compartilhado do rclone está sendo aposentado em 2026, e a versão 1.76.0 já avisa disso em toda chamada. A segunda: **um teste de restauração no Zorin**, com os remotes criados do zero.

Eu fiz a parte que só humano faz: criei o projeto e o cliente OAuth no Google Cloud, publiquei o app (senão o token vence em 7 dias), fiz os logins no navegador e o `rclone authorize`, e digitei as senhas do crypt, que ficam no meu gerenciador de senhas. O Opus conferiu cada comando na `--help` da versão instalada, escreveu e instalou o script e as units, e rodou o envio, a cadeia completa e a restauração. Um subagente leu as páginas da documentação oficial do rclone sobre Drive, crypt e configuração remota.

| Item | Valor |
|---|---|
| Primeiro envio manual | 2 arquivos, 122 MiB em 8,2 s (~15 MiB/s) |
| Backup real | 77,1 MiB, contra os ~61 MB que eu tinha estimado |
| Espaço com 15 dias | ~1,2 GB, mais a lixeira |
| Restauração no Zorin | 77 MiB em 5 s; sha256 igual ao da VPS nos 3 arquivos; 7.385 entradas no tar |

### O que quebrou no backup

- **Trocar o client_id sem trocar o token parece funcionar.** O token de acesso antigo continua válido por até uma hora; depois a renovação falha. O agente achou pelo campo de validade do token, sem exibir o token. Eu tinha respondido `n` para "Token already configured - replace it?" duas vezes; a resposta certa era `y`.
- **O `drive.file` isola por client.** Os arquivos enviados com o client compartilhado ficaram invisíveis para o client próprio, na mesma conta. Ao trocar de client, é reenviar tudo e apagar a pasta antiga pela web.
- **"Configure this as a Shared Drive?"** Responder `y` com `drive.file` dá erro 403 de escopo insuficiente. É `n`.
- **Campos trocados no `rclone config` interativo.** O escopo foi parar no campo do arquivo de service account. O Opus corrigiu com `rclone config update`.
- **A senha 2 do crypt estava diferente entre as máquinas**, e o sintoma é `bad PKCS#7 padding` ao listar. Só o teste de restauração pegou isso: a senha digitada no Zorin não batia, e a colada do gerenciador bateu. O agente comparou as senhas como "igual ou diferente", sem imprimir nenhuma das duas. **⟨dedução⟩** Sem esse teste, eu só descobriria no dia em que precisasse do backup.
- **O console do Google Cloud em português não usa os rótulos da documentação do rclone.** O que funcionou foi o agente me passar os links diretos de cada tela.

## Este post foi o teste

Este post foi escrito no Zorin, numa sessão nova do app desktop, com uma regra: tudo tinha que vir da memória e do que já estava instalado, sem eu repetir contexto. O agente achou as páginas do blog e das três etapas acima, clonou o blog, conferiu que a captura caiu no projeto certo e subiu o preview local.

Só o Node deu trabalho. O repositório do blog não fixa versão, mas o CI usa a action oficial do Astro, que instala o Node 24 por padrão. O Node 24 entrou pelo gerenciador de versões que eu já usava, com o checksum conferido contra o arquivo oficial do nodejs.org e a assinatura GPG desse arquivo conferida também. E o preview subiu com o Node errado: o processo iniciado pelo app procurava a versão a partir da pasta da sessão, não da pasta do blog, e caía no Node global. A correção foi a configuração do preview entrar na pasta do blog antes de rodar o servidor.

## Valeu a pena?

**⟨dedução⟩** Sim. Configurar uma máquina nova passou a ser um bootstrap de 17 minutos, e o resto do tempo foi gasto em coisa que só humano faz: sudo, login e senha. A memória agora tem uma cópia cifrada fora da VPS, e essa cópia foi testada numa restauração de verdade, não só enviada.

**⟨dedução⟩** E o padrão da divisão de trabalho se repetiu nas três etapas: eu decido e faço o que envolve credencial; o Opus decide junto, revisa e roda o que é sutil; o Sonnet escreve código com especificação fechada. As armadilhas que pegaram foram quase todas de fronteira entre sistemas: Windows e Linux, client compartilhado e client próprio, a senha de uma máquina e a da outra.

O que ainda está aberto:

- **O Codex** fica para mais à frente, ainda sem previsão. Não é prioridade agora: funcionando bem no Claude Code, no Codex é questão de ajuste.
- **O notebook** vai ser configurado, mas também não agora.
- **Uma sessão real do Copilot CLI no Linux** ainda não foi testada.
- **O primeiro envio automático** do backup, depois do timer da madrugada, ainda precisa ser conferido.
- **Os itens da crítica do workflow v1**: portões automáticos de teste, cobertura, lint e privacidade; teste de mutação; e uma regra fixa para conferir o relatório dos subagentes. Quero trabalhar neles amanhã, se der tempo, ou na segunda à noite.

O item 7 daquela crítica, "versionar o workflow", está feito.

## O próximo experimento

Também quero testar um modelo local sem censura no Zorin, para um possível post sobre uma pergunta que me incomoda: estamos usando IA para programar, tudo bem, mas e a segurança?

A ideia é o Claude Fable 5.2 montar uma estrutura padrão de mercado, com API em .NET, Keycloak, PostgreSQL, HTTPS e proxy reverso, com a instrução de garantir o máximo de segurança que conseguir. Depois, o modelo local recebe o endereço, algumas ferramentas de pentest e liberdade para atacar. No fim, quero ter uma ideia se código escrito por IA segura o ataque de um modelo sem censura rodando em casa.

Se ele conseguir entrar, o post não vai mostrar como. Vai mostrar como proteger melhor as aplicações.

Por hoje é isso. Está na hora de jogar um GTA VI com o [PushFPS](/posts/pushfps-five-prs/) e testar mais um pouco o firmware da [placa de captura](/posts/latency-hunt-lowlat-capture/).
