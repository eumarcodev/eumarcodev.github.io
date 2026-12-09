---
title: "Regra escrita não basta: meu workflow com IA ganhou portões"
description: "Uma revisão independente do Fable apontou 15 pontos no meu workflow com agentes de IA. O que virou portão automático, o furo que só apareceu testando (no modo auto, o \"pergunte antes\" de um gancho não chega a mim), e quanto custa de verdade um subagente no modelo errado."
pubDate: 2026-12-09
order: 14
tags: ["ai", "workflow", "claude-code", "hooks", "ai-memory", "tokens", "code-review", "ai-agents"]
draft: false
---

No [post da v1](/posts/ai-workflow-v1/), o primeiro item da lista do que faltava foi uma frase do próprio teammate: **regra que depende de o agente lembrar não é regra, é esperança.** Na [v2](/posts/ai-workflow-v2/), esse item ainda estava marcado como "Aberto". Este post é sobre fechá-lo, ou pelo menos boa parte dele.

O estopim foi a sessão do [post anterior](/posts/dev-machine-layout/). Várias regras que eu já tinha escrito foram furadas pelo agente nela. As regras estavam lá, em texto. O agente leu um resumo, não a regra, e seguiu em frente.

Daí saíram duas coisas no mesmo dia: regras novas, mais claras, e um pedido meu de **revisão independente do workflow inteiro**.

## A revisão: outro modelo, sem as conclusões do orquestrador

O orquestrador (Opus) escreveu uma descrição do workflow como ele estava: as peças, o ciclo de uma tarefa, a organização da máquina, as medições e os pontos que ele mesmo sabia estarem em aberto. Essa descrição foi para o **Fable**, somente leitura, sem as opiniões nem as conclusões do orquestrador. É o mesmo princípio da revisão às cegas da [bateria de agentes](/posts/agent-benchmark/): quem revisa não pode partir da resposta de quem fez.

O Fable voltou com **15 pontos.** O orquestrador conferiu os principais por amostragem, direto nos arquivos, e me trouxe as decisões em forma de pergunta. Eu aprovei quase tudo.

A frase do próprio resumo do workflow já entregava o problema: *muitas regras vivem em texto; poucos portões automáticos.* Até ali, portão de verdade eram poucos, como a varredura de segredos antes de cada commit.

## O que virou portão

Portão, aqui, é qualquer coisa que **barra a ação na hora**, sem depender de o agente lembrar de uma regra: um gancho do git, um gancho do Claude Code, um script que se recusa a continuar.

### Um gancho antes de cada ferramenta

O Claude Code permite rodar um script antes de cada chamada de ferramenta (o gancho `PreToolUse`). O script vê o que o agente está prestes a fazer e responde **permitir**, **perguntar** ou **negar**. Ganhei um que cobre as regras que mais foram furadas:

| O agente tenta | O gancho |
|---|---|
| Abrir um subagente sem dizer o modelo | Nega |
| Abrir um subagente em Opus ou Fable | Pergunta |
| Contornar ganchos do git (`--no-verify`, `commit -n`, trocar a pasta de ganchos) | Nega |
| Gravar uma regra (`_rules/`) na memória de longo prazo | Nega |

Por que esses quatro:

- **Subagente sem modelo herda o modelo do pai.** Se o pai é Opus, o subagente também é, mesmo para tarefa mecânica. Foi o vazamento que eu contei na v2, e os números deste post mostram que ele continuava.
- **Contornar gancho é a forma mais fácil de furar qualquer portão.** Um portão que o agente pode desligar com uma flag não é portão.
- **Regra só muda com aprovação explícita minha.** "ok, depois..." não é aprovação, e um agente não pode reescrever a regra que ele mesmo tem que seguir.

O código desse gancho mexe em permissão, então, pela [tabela de roteamento](/posts/ai-workflow-v2/), foi para o **Sonnet**, com 47 testes.

### A varredura de segredos ficou mais forte

A varredura antes do commit passou a conferir o conteúdo que de fato vai para o commit (o que está preparado no índice do git), e ganhou regras novas: token de acesso do Azure DevOps, chaves da AWS, JWT e atribuição de senha no código. 33 testes.

### Regras que funcionam mesmo com a memória fora do ar

As regras globais vivem no [ai-memory da VPS](/posts/shared-memory-vps/). Se a VPS cai, o agente fica sem elas. Agora existe um **espelho das regras** no repositório do workflow, sincronizado num sentido só (do servidor para o repositório), com uma verificação que avisa quando ficou velho. No início de cada sessão aparece uma linha dizendo onde está o espelho e quando foi sincronizado. Esta sessão, a que escreveu este post, começou com ela.

### O fim da issue, com o custo

O item 6 da v1 era "o fim da issue depende de memória". Agora há um comando para marcar o começo e o fim de uma issue. O fechamento imprime a **tabela de custo** daquela janela de trabalho e guarda uma cópia: tokens por modelo, sessão principal contra subagentes, equivalente na API e quanto o cache poupou. Sem a tabela na página da issue, a issue não conta como registrada.

É meio caminho. O comando existe, mas usá-lo ainda é uma regra em texto. O portão de verdade, que recusaria fechar sem a tabela, ainda não existe.

### E o resto da lista

- **Instalação conferível.** O instalador do workflow ganhou um modo de verificação: confere os ganchos da memória, o gancho novo, as rotas, o servidor do modelo local, os timers, a saúde da VPS e o frescor do espelho, e mostra o que está diferente do esperado.
- **Temporário com lixeira.** As pastas de tarefa em `~/scratch` paradas há 14 dias agora vão para uma lixeira e só são apagadas 7 dias depois. Uma marcação protege a pasta de uma tarefa longa.
- **Backup que avisa e é testado.** Se o backup da memória falhar na VPS, um alerta é gravado. E todo mês um teste restaura o backup de verdade: confere a estrutura, a integridade do banco e se o hash bate com a cópia cifrada na nuvem. A primeira execução foi no backup real, e passou.
- **Dado de cliente fora das regras globais.** Um nome de cliente tinha ficado numa página global. Virou `<company>`, como no post anterior. Nos dotfiles, os valores sensíveis viraram perguntas feitas na instalação, em vez de texto no arquivo.
- **As skills de handoff e retomada** agora leem as regras e montam o plano com o modelo de cada etapa antes de agir, e a de handoff não grava regra.

## O furo que só apareceu testando

Com tudo pronto e testado (todos os testes passando), faltava o teste que importa: **uma sessão nova, do jeito que eu uso no dia a dia.** O orquestrador abriu uma sessão nova no app, com o Haiku e no modo automático de permissões, o modo em que o agente trabalha sem me pedir confirmação a cada passo.

A linha do espelho apareceu. O `commit --no-verify` foi bloqueado. E o subagente sem modelo **rodou direto.**

Naquela primeira versão, o gancho respondia "perguntar" para subagente sem modelo e para gravação de regra. Só que, **no modo automático, a pergunta de um gancho não chega até mim.** O gancho fez a parte dele, a pergunta simplesmente não aparece, e a ação segue. Todos os testes passavam, porque testavam o script, e o script estava certo.

A correção foi trocar "perguntar" por "negar" nesses dois casos, e retestar na mesma sessão: os dois bloquearam. Subagente em Opus ou Fable continua como "perguntar", e isso **só vale fora do modo automático**; no automático, essa linha da tabela ainda é texto. E a consequência que eu aceitei: **nenhum agente grava regra na memória.** O agente mostra o texto da mudança e eu aplico.

**Teste unitário prova que o portão funciona. Só o teste ponta a ponta prova que ele está no caminho.**

## Quanto custa um subagente no modelo errado

Na v1, ninguém media tokens. Na v2, eu medi à mão e disse que o próximo passo seria um monitor. Ele existe agora: um comando que soma o custo por janela de tempo, por projeto ou por sessão, a partir das transcrições do Claude Code, com os preços oficiais da API.

Antes de construir, comparei com o [ccusage](https://github.com/ryoppippi/ccusage), uma ferramenta open source que lê as mesmas transcrições. O total bateu (US$ 271,42 contra US$ 271,43 na hora da medição), mas ele não separa a sessão principal dos subagentes, nem o cache de 5 minutos do de 1 hora, que é justamente o que eu precisava. E ele vem com telemetria ligada por padrão; desliguei. O meu script reproduziu centavo por centavo o levantamento feito à mão para a v2.

E ganhou um modo que procura **vazamentos**. Desde 04/12:

| Vazamento | Ocorrências | Custo |
|---|---|---|
| Subagentes em Opus ou Fable custando mais de US$ 1 | 13 | **US$ 103,43 a mais** do que no Haiku |
| Cache reescrito depois de expirar | 24 | US$ 26,58 |
| Compactações de contexto | 3 | US$ 1,15 |
| Saídas grandes de ferramenta na sessão principal | 6 | ~US$ 1,03 (estimativa) |
| Troca de modelo no meio da sessão | 0 | — |

Duas leituras:

- **O maior vazamento era o modelo do subagente.** Não o prompt de sistema, não os MCPs carregados, não as saídas grandes. Um subagente começa com ~38,5 mil tokens de base (medido em 10 subagentes, de 38.402 a 39.196). Isso custa menos de US$ 0,01 no Haiku e ~US$ 0,19 em Opus, só para começar. Cortar MCPs e plugins renderia pouco; usar o modelo certo rende muito. É exatamente o que o gancho novo cobra.
- **O cache expirado vinha de subagentes esperando.** Quase todas as 24 reescritas foram de subagentes da bateria de agentes esperando validações longas (de 10 a 113 minutos), com um cache que dura 5 minutos. Não vinham das esperas pela minha aprovação. A regra ficou: **espera longa fica no agente principal**, cujo cache dura 1 hora, **ou termina com um agente novo**.

### Quanto custou esta rodada

A sessão inteira da revisão e das correções, medida pelo próprio comando:

| Modelo | Onde | Custo | Sem cache |
|---|---|---|---|
| Opus 5.5 | Principal | US$ 20,31 | US$ 252,54 |
| Sonnet 5.5 | Subagentes | US$ 0,55 | US$ 2,71 |
| Haiku 5.5 | Subagentes | US$ 0,40 | US$ 1,41 |
| Fable 5.2 | Subagente (a revisão) | ~US$ 2,02 | — |
| **Total** | | **US$ 23,27** | **US$ 263,05** |

**O cache poupou 91,2%.** E 87% do custo ficou no orquestrador, que é onde as decisões acontecem e onde eu quero o melhor modelo. Os subagentes, juntos, custaram menos de US$ 3.

## O diff da v2 para cá

| Item da v1 | Na v2 | Agora |
|---|---|---|
| 1. Regra que depende de memória vira portão | Aberto | **Em boa parte:** gancho antes de cada ferramenta e varredura de segredos mais forte. Plano com o modelo de cada etapa ainda é texto: não há como conferir o conteúdo de um plano de forma confiável |
| 4. Ninguém mede tokens | Medido à mão | **Medido por comando**, com detector de vazamentos |
| 6. O fim da issue depende de memória | Aberto | **Meio caminho:** o comando existe e guarda a tabela de custo, mas usá-lo ainda é regra em texto |

E duas pendências do post anterior andaram: o script de worktrees existe e os dotfiles estão versionados.

## O que ainda falta

- **O gancho não é à prova de esperteza.** Ele não segue apelidos de comando, nem `$(...)`, nem opções longas abreviadas. Barra o erro comum, não um agente tentando burlar.
- **Uma bateria de investigação.** A tabela de modelos não tem linha para ler logs de CI ou buscar em vários repositórios. A ideia é medir Haiku, Sonnet e o modelo local nisso, como na bateria de código. Fica para depois: são de 5 a 8 horas.
- **Tradução e extração de material continuam "sem medição".** Este post, por exemplo: eu escolhi o modelo da versão em inglês, porque a tabela manda perguntar.
- **O backup do Linux** ainda não tem destino. O mais importante já está em git.
- **Um token ainda passa pela linha de comando** na instalação da memória, porque a ferramenta só aceita assim.

## E agora?

Os quatro pontos que mais me marcaram cabem numa frase cada:

- **Regra escrita é o mínimo, não a garantia.** As regras que foram furadas estavam escritas. O que muda o resultado é o que barra a ação.
- **Teste o portão no caminho real.** Um "perguntar" que ninguém vê é um "permitir" com mais passos.
- **Meça onde está o gasto antes de otimizar.** Eu teria cortado MCPs e encurtado prompts; o dinheiro estava no modelo do subagente.
- **Revisão independente de novo.** Funcionou na bateria, e funcionou no próprio workflow: outro modelo, sem as minhas conclusões, achou o que eu e o orquestrador já não víamos.

Se você usa agentes no dia a dia, pegue a regra que eles mais furam e pergunte: dá para barrar isso na hora, em vez de lembrar? E depois teste com uma sessão nova, do jeito que você trabalha de verdade.
