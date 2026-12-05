---
title: "Meu workflow com IA, v1: um teammate, não vibecode"
description: "Do ChatGPT em 2023 ao TurboQuant no llama.cpp, do Claude Pro ao Max: como eu trabalho hoje com IA como teammate, com regras, subagentes, memória de longo prazo e eu decidindo o que entra. E a crítica que o próprio teammate fez do processo."
pubDate: 2026-12-05
order: 6
tags: ["ai", "workflow", "claude-code", "ai-memory", "llama-cpp", "local-ai", "lowlat-capture", "pushfps"]
draft: false
---

No [post dos 62 → 46 → 25 ms](/posts/latency-hunt-lowlat-capture/) eu disse que foi ali que começou a nascer o meu jeito de trabalhar com IA, e que talvez virasse um post. Virou. Esta é a versão 1, escrita do jeito que está hoje, com os defeitos à mostra.

Antes de tudo, o recado principal: isto não é vibecode. Nem perto. Tem processo, tem regra rígida, tem engenharia e arquitetura de software por trás. A IA entra como ajudante, mas tudo começa em mim: a ideia, a decisão de arquitetura, o que entra, como entra e o que sai, de uma lib simples a uma funcionalidade inteira. Eu aceito solução vinda do agente, mas só depois de entender, validar e aprovar. Cada linha de código passa pela minha revisão, e o que está errado eu ajusto antes de subir.

## Como começou: um cético conversando com o ChatGPT

Comecei a usar o ChatGPT logo no começo do boom, no início de 2023. Em janeiro daquele ano o Brasil já era o 5º país que mais visitava o site da OpenAI, segundo levantamento da Semrush [citado pela Forbes Brasil](https://forbes.com.br/forbes-tech/2023/05/brasil-ja-e-o-5o-pais-que-mais-usa-chatgpt-homens-representam-89-de-acessos/). Eu era um desses acessos, tentando entender como aquilo funcionava: perguntava umas coisas, pedia uns códigos. E passava mais tempo corrigindo o código que ele me dava do que usando de fato.

Eu era meio cético quanto à IA para desenvolvimento. Para quem trabalha com sistemas de baixa latência e embarcados há uns 15 anos, código que "parece certo" não vale nada.

Há uns dois anos conheci a Anthropic, usando o [Cline](https://github.com/cline/cline) no VS Code, ainda sem entender direito como tudo funcionava por baixo. Depois começou a febre do RAG: estudei, apliquei, cheguei a montar banco vetorial. Mas ainda faltava alguma coisa. Faltava um workflow de trabalho para quem realmente trabalha com engenharia de software e quer algo profissional, seja no trabalho formal, seja nos projetos de garagem.

## Entendendo por dentro: IA local no ZorinOS

O que virou a chave foi entender como a coisa funciona por dentro, e para isso eu precisava rodar os modelos na minha máquina. Meu interesse cresceu depois que conheci o canal [AI ProgBr](https://www.youtube.com/@AIProgBr), que fala de IA local, offline e open source.

Meu Windows é o ambiente mais profissional, então as brincadeiras com modelo local ficam no dual boot com ZorinOS. A trilha, pelas datas dos arquivos:

- **Fim de agosto de 2026:** Ollama, os primeiros modelos rodando em casa.
- **Setembro de 2026:** clonei o [fork do llama.cpp com TurboQuant](https://github.com/TheTom/llama-cpp-turboquant), compilei com HIP para a RX 9070 XT e fui medir. O [TurboQuant](https://arxiv.org/abs/2504.19874) é um método do Google Research que quantiza o cache KV para uns 3 bits sem treino nem calibração; no llama.cpp oficial ele ainda é só um [pedido de recurso](https://github.com/ggml-org/llama.cpp/issues/20977). Testei vários Qwen; o script que sobrou roda o `llama-bench` no Qwen3.6-35B-A3B (um MoE) com o cache de valores em `turbo3` e faz uma busca binária de quantas camadas de experts precisam ficar na CPU: com 10 não cabe, com 20 roda.
- **Novembro de 2026:** um teste do Claude Code apontado para um Qwen3.8-27B local: ~38-42 tokens/s com ROCm e MTP, ~14 tokens/s com Vulkan sem MTP. Dá para trabalhar, mas ainda não é o teammate principal.

Rodar modelo local, aprimorar meus prompts e montar um workflow que fizesse sentido para mim foi o que me fez ver o poder que isso pode trazer para os meus projetos. Entender onde o modelo erra (contexto que estoura, quantização que degrada, prompt vago que vira alucinação) é o que permite desenhar regras que seguram esses erros.

## Princípios de engenharia

O código que sai daqui tem que poder ser mantido por um programador experiente que nunca falou com a IA. Isso vale para os projetos de garagem e para o meu dia a dia programando. Os princípios:

- **Eu decido.** A ideia, a arquitetura, o que entra, como entra e o que sai. Solução vinda do agente só entra depois de eu entender, validar e aprovar.
- **Cada linha passa pela minha revisão.** O que está errado eu ajusto antes de subir.
- **Padrões consolidados, nada inventado.** Clean Code, SOLID, Clean Architecture e Vertical Slice; DDD só quando é preciso. As camadas são as que a aplicação pede, nem mais nem menos. Nada colocado porque ficou bonito, nada alucinado pelo agente.
- **Testes que garantem regra de negócio.** Cobertura mínima de 90%, com testes unitários que reflitam a regra de negócio, e eu reviso os testes também, para o agente não escrever teste só para bater cobertura. Cobertura de código não garante qualidade; testes bem escritos, sim.
- **Medir antes de afirmar, com mais de um instrumento.** Quando o assunto é performance, a medição segue a ordem A/B/B/A: roda a versão A, a B, a B de novo e a A de novo, para que aquecimento, temperatura e ruído de fundo pesem igual para os dois lados.
- **Portas de verificação antes de qualquer ação perigosa.** No [lowlat-capture](https://github.com/eumarcodev/lowlat-capture#how-this-project-is-run-engineering-principles-and-ai), por exemplo, nada era gravado na flash da placa sem passar por elas.
- **Erros da IA às claras,** com o jeito como foram pegos.
- **Quando a IA apanha, eu assumo as rédeas.** Se o agente está apanhando muito para resolver alguma coisa, eu faço, explico, e o que aprendi vai para a memória de longo prazo, para não acontecer de novo.

## O workflow v1

### Regras globais

Um arquivo de regras que vale para todo projeto (o `CLAUDE.md` global do Claude Code) diz três coisas:

1. **Conversa comigo em português; o que vai para o repositório (código, commits, PRs) em inglês.**
2. **Ao fim de cada issue testada, gravar o aprendizado na memória:** números medidos, como foi resolvido, armadilhas novas, procedimentos que mudaram e o estado final. Atualizando as páginas existentes, sem duplicar.
3. **Delegar a execução a subagentes, com o modelo escolhido pela dificuldade.**

### Controle de sessão e de tokens: subagentes

Eu tenho um viés forte de controle de sessão e de tokens. O contexto do agente principal é caro e finito, e o que entra nele cedo atrapalha o raciocínio depois. Então a regra é:

| Modelo | Papel |
|---|---|
| Opus | Orquestra: decide, divide, revisa. Faz o que é sutil, onde um erro falseia o resultado |
| Sonnet | Código com especificação fechada |
| Haiku | Tarefa mecânica, sem decisão |
| Fable | Com cautela: revisão independente, só leitura, em pontos críticos, ou quando o Opus não resolve em duas tentativas |

Leituras em três ou mais repositórios, diffs, logs e investigação de CI vão para subagente, que volta com no máximo 25 linhas. Antes de cada comando, a pergunta é: a saída bruta ficaria no meu contexto? Se sim, delega. Decisões, ações irreversíveis, credenciais e a conversa comigo ficam no principal. E o relatório do subagente não é prova: o principal confere antes de dizer que está pronto.

Essa regra nasceu de erro. No fim de novembro, em duas sessões longas, levantamentos e diffs de vários serviços ficaram no agente principal e incharam o contexto. Cada passo parecia "só umas chamadas"; somados, eram o grosso da sessão.

### Memória de longo prazo: ai-memory

Eu uso o [ai-memory](https://github.com/akitaonrails/ai-memory), do Akita, open source. Ele é ligado aos hooks do Claude Code (início e fim de sessão, cada ferramenta, compactação de contexto, subagentes) e mantém um wiki por projeto: `decisions/`, `procedures/`, `gotchas/`, `_rules/`. Por enquanto eu só uso; ainda não achei nada que eu possa ajudar a melhorar.

Na prática, é o que deixa uma sessão nova continuar sem eu repetir o contexto. Uma tarefa longa termina com uma página de brief e um handoff, e a sessão seguinte começa lendo essas páginas e as regras do projeto.

### Skills, prompt frameworks e MCPs

- **REA** (reverse-engineer-anything, do pacote `rea-agents`): skill de engenharia reversa de binários, firmware e apps, com evidência do artefato. Foi o tipo de trabalho que apareceu no firmware da placa de captura.
- **Skills de git** (plugin git-workflow) para branch, commits convencionais e PRs até o merge.
- **Agentes e skills por projeto:** no fork do Veyra-NRVideo, por exemplo, há agentes separados para build, código, operação e revisão.
- **Prompt frameworks:** [RACE](https://www.acronymat.com/2024/12/22/race-prompt-framework/) (Role, Action, Context, Execute), [RTF](https://www.rtfprompt.com/framework.php) (Role, Task, Format), e também AUTOMAT e PACEF, que estão [neste resumo do Na Prática](https://napratica.org.br/noticias/automat-pacef-race-as-principais-tecnicas-para-criar-bom-prompt-de-ia). O PACEF é o RACE com exemplo e formato: papel, ação, contexto, exemplo, formato. Uso uma skill que reescreve um prompt meu no padrão RACE antes de mandar para o Sonnet.
- **MCPs:** o próprio ai-memory e o context7, que traz a documentação atual de uma biblioteca antes de qualquer código que use ela. É o antídoto para o agente que "lembra" de uma API de dois anos atrás.

## Do Pro ao Max, e a meta do Ultra

Neste mês saí do Claude Pro para o Claude Max, porque agora vamos enrolar o cabo com projetos. O Max não tem mais os níveis de 5x e 20x: o antigo 20x virou o plano Ultra. A meta é clara, meio piada, meio sério: chegar ao ponto em que o Max não dê mais conta e eu precise subir para o Ultra. Se isso acontecer com o controle de tokens que descrevi acima, é porque o volume de trabalho real cresceu, não o desperdício.

## O que o teammate acha que falta

Pedi para o próprio teammate revisar o workflow como faria num PR: apontar falhas e passos que faltam. Ele conferiu cada item nas minhas configurações e nos repositórios. Os que entram aqui:

1. **Regra que depende de o agente lembrar não é regra, é esperança.** Boa parte das regras (idioma, o que pode ou não aparecer em público, gravar na memória ao fim da issue) é texto que o agente precisa lembrar. O passo seguinte é transformar o que der em portão automático em cada projeto: hook, pre-push ou CI que roda os testes, confere os 90% de cobertura, o lint e as checagens de privacidade, e barra o que não passar.
2. **O portão mede cobertura, mas não mede se o teste pega bug.** Hoje quem garante que os testes refletem a regra de negócio é só a minha revisão. Teste de mutação (mudar o código de propósito e ver se algum teste falha) daria um número para isso, e combina com a regra de medir antes de afirmar.
3. **Não há regra fixa do que conferir num relatório de subagente.** Já aconteceu de um subagente misturar datas de release de dois projetos. Falta uma revisão independente, que confira cada número e cada afirmação contra a fonte antes de o resultado virar decisão.
4. **Ninguém mede tokens.** Eu quero controle de tokens e quero saber quando o Max deixa de dar conta, mas nada registra o consumo por sessão e por subagente. Pela minha própria regra, falta o instrumento.
5. **A IA local não tem papel no workflow.** O Qwen local roda a ~40 tokens/s no ZorinOS, mas nenhuma regra diz quando usar: tarefa mecânica, dado privado, trabalho offline.
6. **O fim da issue depende de memória.** Gravar o aprendizado e deixar o handoff é regra, mas nada confere se foi feito.
7. **O workflow não é versionado.** As regras, as skills e as configurações não estão num repositório, então a v2 deste post não teria um diff contra a v1.

## E agora?

Este workflow não é sobre um projeto: é sobre o meu dia a dia programando com um teammate de IA, e a ideia é evoluir para que ele sirva em qualquer projeto em que eu use IA. Penso em criar um repositório com ele e, talvez, um plugin que possa ser usado no Claude Code, no Codex e em outros harness, para outras pessoas usarem também. Resolver o item 7 da lista acima é o primeiro passo para isso.

A v2 deste post deve vir quando os itens acima estiverem resolvidos, com o diff da v1 para a v2 à mostra.

Os projetos em que esse workflow foi testado na prática estão nos posts anteriores: a [caça à latência com o lowlat-capture](/posts/latency-hunt-lowlat-capture/) e os [cinco PRs no PushFPS](/posts/pushfps-five-prs/).
