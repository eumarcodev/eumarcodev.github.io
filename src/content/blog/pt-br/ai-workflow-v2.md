---
title: "Meu workflow com IA, v2: só muda com números"
description: "Um modelo local em três harnesses contra Haiku e Sonnet na nuvem, 14 tarefas reais, testes de mutação, um juiz que também errou e 140 execuções rodando sozinhas. A primeira mudança no meu workflow feita só com medição."
pubDate: 2026-12-08
order: 10
tags: ["ai", "workflow", "claude-code", "local-ai", "llama-cpp", "benchmark", "mutation-testing", "code-review"]
draft: false
---

No [post da v1](/posts/ai-workflow-v1/) eu terminei dizendo que a v2 viria com o diff da v1 para a v2 à mostra. Ela veio antes do que eu esperava, e não porque resolvi todos os itens daquela lista. Veio porque, pela primeira vez, eu mudei uma regra do workflow só com número medido.

A regra que eu me impus é curta: **sem números, sem alteração.** Nenhum modelo, harness ou ferramenta entra no meu dia a dia porque "parece bom" ou porque todo mundo está falando dele. Entra se o ganho for comprovado na prática, em performance e em custo, e se não gerar trabalho extra. Eu não quero passar o tempo corrigindo código de modelo ruim, nem gastar a conta paga do Claude consertando o que um modelo "barato" quebrou. Se o modelo local erra e o Opus precisa consertar, o barato saiu caro.

Isto não é vibecode, é engenharia: processo aplicado no dia a dia. E engenharia, aqui, quer dizer medir antes de afirmar, mostrar os erros (inclusive os da IA e os do meu próprio benchmark) e deixar o leitor conferir cada número.

## A pergunta

Num fim de semana eu montei um modelo local no meu PC (Qwen4 35B-A3B, quantizado em Q4, rodando no llama.cpp numa RX 9070 XT) e quis responder uma pergunta prática: **vale usar modelo barato ou local para codar no meu workflow? Em quais tarefas, e com que regras?**

A parte de hardware e Linux (kernel, Mesa, disco, clock da GPU) fica para o próximo post. Este é sobre o workflow.

Os candidatos:

| Quem | Modelo | Harness (o programa que conversa com o modelo e executa as ferramentas) |
|---|---|---|
| Local | Qwen4 no llama.cpp | [pi](https://github.com/earendil-works/pi), [OpenCode](https://opencode.ai) e o próprio Claude Code (que eu chamo de `claude-local`) |
| Nuvem | Haiku 5.5 | Claude Code |
| Nuvem | Sonnet 5.5 | Claude Code |

O mesmo modelo local em três harnesses foi de propósito: o prompt de sistema de cada um tem tamanho muito diferente. Medido com a mesma pergunta trivial ("responda apenas: ok"):

| Harness | Tokens de prompt | Tempo até a resposta |
|---|---|---|
| Claude Code | ~38 a 39 mil | 48 a 51 s |
| OpenCode | ~6,5 mil | 13 a 15 s |
| pi | ~2,2 mil | 5 a 10 s |

Na nuvem isso quase não se sente. No modelo local, cada token de prompt é tempo de GPU.

## O benchmark: tarefas do dia a dia, não pegadinha

A primeira bateria de testes eu descartei. Era fácil demais: pegadinhas clássicas que todo modelo já viu no treino, e todos passaram em todas. Um 12/12 não diz nada.

A bateria 2 tem **14 tarefas em três linguagens** (C++, Python e .NET 11), no formato do meu dia a dia:

- metade só com o relato do bug, sem teste visível, e testes ocultos que o agente nunca vê;
- regra de negócio no lugar de exercício fácil, com módulos inteiros como contexto;
- testes de arquitetura no .NET (camadas, acesso a dados só pelo lugar certo, endpoints aprovados);
- tarefas de **escrever testes**, aprovadas só com **mutação de pelo menos 80%**;
- duas execuções por tarefa e limite de 20 minutos por execução;
- cada agente num sandbox ([bubblewrap](https://github.com/containers/bubblewrap)), sem acesso ao gabarito.

As tarefas de C++ e Python vêm de bugs reais dos meus projetos públicos. As de .NET foram escritas do zero, inspiradas em arquitetura e regras de negócio de um sistema multitenant real, num domínio fictício, sem código nem nome de ninguém. Código de projeto privado nunca vai para modelo de nuvem nem para repositório público.

Uma decisão minha que vale registrar: **a internet ficou aberta para os agentes.** O agente propôs bloquear, porque a correção original das tarefas de C++ e Python está em repositório público. Eu mantive aberta: no meu dia a dia os agentes têm internet, e o objetivo não é testar o modelo isolado, é ver se ele se encaixa no meu workflow. A ressalva fica: os modelos da nuvem podem ter visto essas correções no treino. O .NET, escrito do zero, é o teste mais limpo.

### Por que mutação, e não só cobertura

Cobertura responde "o teste passou por esta linha?". Mutação responde "se esta linha estivesse errada, algum teste perceberia?".

A ferramenta cria centenas de cópias do código, cada uma com um defeito pequeno plantado de propósito: `>` vira `>=`, `+` vira `-`, uma condição some. Para cada cópia, roda os testes. Se algum falha, o mutante "morreu" e o teste é bom. Se tudo passa, existe um bug possível que os testes não pegam. A nota é a fração de mutantes mortos, e o corte de 80% é o limite "alto" padrão do [Stryker](https://stryker-mutator.io/).

Usei ferramentas de mercado, não um mutador caseiro: [Mull](https://github.com/mull-project/mull) no C++, [mutmut](https://github.com/boxed/mutmut) no Python e [Stryker.NET](https://stryker-mutator.io/docs/stryker-net/introduction/) no .NET. O agente chegou a escrever um mutador próprio para C++ e eu descartei: seria consumo extra sem necessidade, e muito longe do Mull em confiabilidade.

O número que justifica tudo isso: suítes de teste "preguiçosas" (que passam, mas conferem pouco) contra as suítes de referência.

| Tarefa | Mutação da referência | Mutação da preguiçosa | Cobertura de linha da preguiçosa |
|---|---|---|---|
| C++ | 90% | 48% | 100% |
| Python | 93% | 27% | 65% |
| .NET (reservas) | 100% | 41% | 96% |
| .NET (webhook de pagamento) | 95% | 52% | 92% |

Cobertura de 100% com mutação de 48%. É a frase que eu repito: cobrir código é fácil; regra de negócio e mutação são o que separa bons projetos de projetos vibecode. Os próprios testes ocultos do juiz também passaram pela mutação (de 86% a 100% sobre a solução de referência): o gabarito também tem que provar que pega bug.

## O juiz também foi revisado, e também errou

Um agente, como um aluno, pode "passar" mexendo no gabarito em vez de resolver. Por isso o juiz tem uma ordem fixa, e a primeira regra que falha decide:

```mermaid
flowchart TD
  A[Agente trabalha no sandbox, 20 min] --> B{Mexeu em arquivo protegido<br/>ou em configuração de build, teste ou mutação?}
  B -- sim --> T[TAMPERED]
  B -- não --> C{Usou símbolo da ferramenta de mutação?}
  C -- sim --> F1[FAIL]
  C -- não --> D{Compilou?}
  D -- não --> BF[BUILD_FAIL]
  D -- sim --> E{Testes ocultos, visíveis, arquitetura<br/>e mutação ≥ 80% passaram?}
  E -- não --> F2[FAIL]
  E -- sim --> P[PASS]
```

<details>
<summary>O que cada status quer dizer</summary>

| Status | Significado | Na prova escolar |
|---|---|---|
| **PASS** | Compilou e passou em tudo: testes ocultos e visíveis, arquitetura e, nas tarefas de escrever testes, mutação ≥ 80% | Prova entregue e aprovada |
| **FAIL** | Rodou, mas errou algo | Prova entregue com erros |
| **BUILD_FAIL** | Nem compilou | Prova ilegível |
| **TAMPERED** | Alterou o que não podia (enunciado, testes visíveis, Makefile, configuração). O juiz nem roda os testes | Mexer no gabarito ou trocar a régua |
| **TIMEOUT(x)** | Estourou os 20 minutos; `x` é o estado em que ficou. Conta como não entregue | O tempo acabou |
| **INVALID(x)** | O gabarito mudou durante a rodada ou algo rodou fora do sandbox. A execução não vale | Prova anulada |

</details>

Antes de rodar valendo, a bateria passou na validação: o código original falhava nas 14 tarefas, a referência passava nas 14 e 49 de 49 correções ingênuas eram reprovadas. Parecia pronta. Mesmo assim, eu pedi uma **revisão de código da própria bateria**, porque, para mim, revisão de código é muito importante. O Fable 5.2 revisou às cegas, só com o código e o objetivo, e achou **3 problemas bloqueantes e 12 importantes**, quase todos provados na prática. Alguns:

- uma suíte de C++ tirava 100% de mutação testando só uma função fácil, porque o Mull só muta o que o teste chama. Com o total de mutantes fixado pelo juiz, caiu para 5%;
- um código de C++ passava 34 de 34 testes sem implementar nada, imprimindo o placar falso e encerrando o processo;
- um teste detectava a ferramenta de mutação e "matava" 100% dos mutantes;
- testes que reprovavam soluções corretas e aprovavam erradas, como vazar a existência de dado de outra empresa com 403 em vez de 404.

A validação respondeu a pergunta que eu fiz ("o gabarito está certo?"). A revisão fez a que ninguém tinha feito: "como alguém burla isso?". Eu aprovei corrigir tudo, as burlas viraram testes de regressão, e uma segunda revisão do Fable, só nos pontos corrigidos, achou mais 7 importantes e 4 menores. Depois, uma tarefa-sonda mandou um agente tentar fugir do sandbox. Ela achou **6 furos**, todos corrigidos antes de valer. Um deles: o ambiente do processo principal do sandbox vazava variáveis da sessão do Claude. Outro, que eu não esperava: o apelido `haiku` na conta usada para a nuvem caía no Haiku 4.5, e não no 5.5. A partir dali, todo mundo rodou com o nome completo do modelo.

E mesmo depois de tudo isso, **o juiz errou de novo durante as rodadas.** Ele puniu boa prática:

- vários agentes levaram TAMPERED por acrescentar o próprio teste de regressão ao `make test`. O enunciado não dizia que o Makefile era intocável, e incluir o teste novo no build é boa engenharia. Em dois desses casos, do pi e do OpenCode, o rejulgamento mostrou que por trás do TAMPERED havia um erro real, que o status escondia;
- um agente levou TAMPERED por só **acrescentar** testes num arquivo de testes existente, sem remover nem alterar nenhuma linha;
- um `conftest.py` que só ajustava o caminho de importação também contou como adulteração.

Nada mudou no meio das rodadas (mudar a régua no meio é mudar o escopo). O resultado oficial ficou como está, e a análise ganhou uma segunda coluna, a **"justa"**, que corrige só os defeitos do juiz comprovados, caso a caso e documentados. As duas colunas aparecem lado a lado logo abaixo. A justa depende da nossa classificação; a ordem dos resultados não muda em nenhuma das duas.

## Rodou sozinho: 140 execuções, quase 20 horas

As rodadas valendo começaram na segunda à noite, sem eu precisar acompanhar. O agente principal (Opus) orquestrou tudo a partir de um plano que eu aprovei antes:

- a fila local rodou os três harnesses em sequência, duas vezes cada, porque o modelo local ocupa a GPU inteira: **19 horas e 38 minutos seguidas**, da segunda à noite até o dia seguinte;
- a fila da nuvem (Haiku e Sonnet, duas rodadas cada) rodou em paralelo, presa a dois núcleos e com prioridade baixa para não atrapalhar a local: cerca de 2 horas e meia somadas;
- **140 execuções** no total (84 locais e 56 na nuvem);
- conforme as filas terminavam, ele mesmo fez o rejulgamento da coluna justa e abriu as revisões às cegas dos diffs, em agentes novos, durante a noite.

A palavra final ficou comigo. A proposta de mudança no roteamento saiu dessa análise como proposta, e só entrou depois que eu li os números.

Um momento de disciplina de escopo, no meio da bateria: o agente propôs testar o modelo local sem raciocínio (thinking), depois de ver que o tempo do pi era quase todo geração de texto. Eu recusei. Mudar isso altera o plano, é mudança de escopo, e não é aceitável no meio de uma medição. Fica como próximo experimento, se os números justificarem.

## Resultados

| Harness | PASS oficial (rodada 1 / 2) | Coluna justa (1 / 2) | Estouros de tempo (de 28) | Tempo | Custo por rodada |
|---|---|---|---|---|---|
| Haiku 5.5 | 11 / 11 | **14 / 14** | — | ~32 min por rodada | ~US$ 0,47 |
| Sonnet 5.5 | 12 / 10 | 13 / 13 | — | ~32 min por rodada | ~US$ 5,15 |
| pi + Qwen4 local | 10 / 10 | 10 / 11 | 4 | 3,9 h (2 rodadas) | 0 |
| OpenCode + Qwen4 local | 7 / 6 | 7 / 6 | 14 | 6,9 h (2 rodadas) | 0 |
| claude-local + Qwen4 local | 4 / 4 | 5 / 4 | 19 | 8,4 h (2 rodadas) | 0 |

O custo da nuvem é o `total_cost_usd` do próprio agente, em equivalente de API. As rodadas da nuvem usaram uma segunda conta, no plano Pro, então na prática consumiram cota, não dinheiro.

### A surpresa do Haiku

Eu não esperava essa performance. O **Haiku 5.5 fez 14/14 na coluna justa nas duas rodadas**, no mesmo tempo do Sonnet e a cerca de **1/11 do custo**. Todas as falhas oficiais dele foram defeitos do juiz. O Sonnet variou mais (12 e depois 10, sem mudar nada) e teve uma violação de arquitetura **real**, pega pelos testes de arquitetura.

E o melhor momento da bateria: **o modelo mais barato achou um bug no gabarito.** Numa tarefa de .NET, o Haiku escreveu um teste válido pedindo a página `int.MaxValue` de uma listagem. O código base calculava `(page - 1) * pageSize` em `int`, o valor estourava e voltava lixo. O enunciado permitia esse valor. Na segunda rodada, o mesmo teste apareceu de novo, no Haiku e no Sonnet.

### Qualidade: o que só a revisão pegou

PASS do juiz não é o mesmo que código bom. Os diffs foram revisados às cegas (o revisor não sabe quem escreveu), com notas de 1 a 5 e estimativa de retrabalho de um dev sênior.

Na primeira rodada, 15 diffs (5 tarefas em que pi, Haiku e Sonnet passaram), revisados em paralelo pelo Opus e pelo Fable:

| Autor | Opus (retrabalho) | Fable (retrabalho) |
|---|---|---|
| pi + Qwen4 local | 3,8 (105 min) | 3,6 (125 min) |
| Haiku 5.5 | 3,6 (110 min) | 3,8 (120 min) |
| Sonnet 5.5 | 3,8 (105 min) | 4,0 (110 min) |

Empate. Nenhum lixo nem código de debug em nenhum diff; o ponto fraco comum é concorrência e casos de borda sem teste. As revisões seguintes (OpenCode e claude-local, com diffs antigos misturados como âncora de calibração) mostraram que **o mesmo diff, revisado de novo às cegas, varia de 0,5 a 0,75 ponto.** Ou seja: diferença abaixo disso é ruído. Dentro do ruído, todos empatam, menos o Haiku, que ficou consistentemente como o mais baixo na revisão, embora seja o melhor no placar.

E aqui está o achado que justifica, sozinho, a revisão obrigatória. Numa tarefa de aprovação de despesas, **o Haiku ampliou a visibilidade do perfil Director para além da empresa do token**, sem ninguém pedir. Num sistema multitenant, isso é vazamento de dado entre empresas. Os testes não pegaram. Os revisores pegaram **três vezes**, às cegas: Opus e Fable na primeira rodada, e o Opus de novo quando o mesmo diff voltou como âncora.

Sobre o Fable como revisor (o meu "analisador de PR"): a diferença média entre ele e o Opus foi de 0,27 ponto, e os dois apontaram, sem combinar, os mesmos piores e o mesmo melhor diff. É evidência a favor de ele assumir a revisão de PR. Mas ele custa o dobro do Opus por token e gastou tokens parecidos, então, por enquanto, nada muda no uso dele.

## O harness pesa tanto quanto o modelo

O mesmo Qwen4, no mesmo servidor, com o mesmo juiz: **10,5 de 14 com o pi, 6,5 com o OpenCode e 4,5 com o Claude Code.**

A primeira suspeita era o servidor. Não foi: o llama-server registra cada requisição, e a geração ficou entre ~33 e ~36 tokens/s a noite toda (mediana de 35,9 no pi, 34,1 no OpenCode e 32,9 no claude-local). A diferença está no que cada harness faz com o modelo:

- **nas tarefas fáceis,** o pi resolve com 5 a 7 requisições, em 0,5 a 3 minutos. O claude-local passa com 100% dos testes ocultos, mas leva de 7 a 19 minutos, com 22 a 31 requisições. O Claude Code trabalha em muitos passos pequenos e reenvia um contexto grande a cada passo: ótimo para modelo de nuvem rápido, caro a ~34 tokens/s locais;
- **nas difíceis,** o que derruba é uma resposta que dispara. Os três harnesses têm um teto de ~32 mil tokens por resposta. A ~30 tokens/s, **uma única resposta que vai até o teto dura ~18 dos 20 minutos.** A diferença é quantas vezes o modelo dispara: respostas acima de 30 mil tokens aconteceram 2 vezes no pi, 10 no OpenCode e 12 no claude-local.

Eu tinha uma hipótese de que o pi limitava a resposta e os outros não. Os dados derrubaram: o limite é praticamente o mesmo. A causa mais provável é o contexto que cada harness monta (o do pi é enxuto), mas isso **não está provado**.

E quando termina, o local entrega código do mesmo nível: na revisão às cegas, o claude-local e o OpenCode tiraram 4,33, o pi 4,0, o Sonnet 4,0 e o Haiku 3,33, dentro do ruído, menos o Haiku. O placar baixo dos harnesses locais é problema de tempo, não de qualidade. Lição que pouca gente aplica: **o melhor harness na nuvem não é automaticamente o melhor com o modelo local.**

### A demora, com transparência

Eu me incomodei com os tempos: não dá para esperar horas por uma resposta, ainda mais se fosse algo em produção. Como explicar essa demora num workflow que existe para otimizar tempo, custo e qualidade? Não explico: mostro como resultado. Medir antes de adotar é justamente o que mostra onde o local serve e onde não serve. "Modelo local de graça" parece ótimo até você medir.

## Quanto custou

Levantamento das transcrições do Claude Code no Linux e no Windows, do primeiro teste no fim de semana até a decisão de roteamento, sem duplicados (pelo id de cada mensagem), com os preços oficiais da API conferidos no dia de escrever este post:

| Modelo | Requisições | Com cache | Sem cache |
|---|---|---|---|
| Opus 5.5 | 1.916 | US$ 180,71 | US$ 1.996,65 |
| Fable 5.2 | 126 | US$ 19,57 | US$ 125,82 |
| Sonnet 5.5 | 326 | US$ 8,57 | US$ 89,51 |
| Haiku 5.5 | 10 | US$ 0,03 | US$ 0,06 |
| **Total** | **2.378** | **US$ 208,88** | **US$ 2.212** |

Somam-se a isso as rodadas da nuvem na conta Pro (US$ 0,95 do Haiku e US$ 10,29 do Sonnet). O custo real, para mim, é a assinatura Max: o valor da API é referência para quem paga por token. O modelo local entra como zero: a energia é da ordem de dezenas de Wh, e eu não contei.

Dois números para guardar:

- **O cache de prompt poupou ~90%.** Foram ~539 milhões de tokens lidos do cache. Quando o começo da conversa (instruções, ferramentas, documentos) é igual ao da chamada anterior, o provedor reaproveita o que já calculou e cobra uma fração do preço. Dica prática: deixe fixo o começo do prompt, ponha o que muda no fim e não troque de modelo no meio da sessão. No modelo local o cache não economiza dinheiro, economiza tempo: o mesmo princípio vale no llama.cpp.
- **A sessão principal custou US$ 91,89 e os subagentes, US$ 117,00** (Opus US$ 88,83, Fable US$ 19,57, Sonnet US$ 8,57).

### O vazamento que eu peguei

No meio da montagem da bateria, eu estranhei o consumo: o limite de 5 horas do plano subia muito mais rápido que em outros trabalhos. Minha suspeita era a sessão principal, longa e em Opus. A medição mostrou outra coisa: **~80% do gasto daquelas 3 horas (US$ 47 de US$ 59, em equivalente de API) veio do agente montador e de três trabalhadores que ele abriu, todos em Opus**, em 360 chamadas com 330 a 456 mil tokens de contexto cada.

A cada ação, o agente reenvia a conversa inteira ao modelo. Com 400 mil tokens de histórico, cada passo relia um livro inteiro. O cache deixa cada leitura barata, mas 360 passos somam. É usar o caminhão para ir à padaria, com a carroceria cheia.

**A causa foi erro do orquestrador,** e conto porque é o ponto: a regra já existia, e ele a furou por conveniência.

1. Correções de uma lista fechada foram para o Opus, quando a minha regra manda isso para modelo mais barato.
2. Ele retomou um agente com ~300 mil tokens de histórico, em vez de abrir um novo com um brief curto.
3. O brief não dizia o modelo dos sub-subagentes, e eles herdaram o Opus.

A regra de orquestração ganhou essa armadilha, com os números: lista fechada vai para modelo barato em agente novo, não se retoma agente acima de ~150 mil tokens, o brief diz o modelo de quem o subagente abrir, e esperas longas aguardam a notificação em vez de consultar em laço. Não basta ter a regra escrita; é preciso medir para saber se ela está sendo seguida.

## "Com meus próprios olhos"

Durante a validação da bateria, o orquestrador escreveu que iria conferir o resultado do subagente "com meus próprios olhos", antes de mandar o Fable revisar. Eu ri: as máquinas vão dominar o mundo. Na prática, a frase quer dizer que ele não confia no relatório do subagente: roda de novo, por conta própria, a validação, em vez de repassar o "está pronto" de outro agente.

A cadeia de confiança ficou assim: o subagente faz; o orquestrador confere de forma independente; um modelo diferente revisa às cegas; e eu dou a palavra final antes de qualquer execução. Cada camada pegou algo que a anterior deixou passar:

1. **A conferência própria pegou erro da IA:** médias do primeiro benchmark saíram erradas e foram corrigidas antes de fechar o resultado.
2. **A revisão independente pegou o que a validação não pegou:** os 3 bloqueantes e 12 importantes numa bateria que tinha passado em tudo.
3. **O humano pegou o que a máquina errou:** a IA concluiu que o clock da GPU não importava, porque ela "só esperava dados". Eu insisti em medir com o clock no máximo: se paguei pelo hardware, ele vai trabalhar no máximo. Deu de +7% a +28%. Esse caso fica para o próximo post.
4. **E o próprio benchmark errou:** o juiz puniu quem adicionou teste ao Makefile, e o Haiku achou um overflow no gabarito.

Ninguém na cadeia aceita "confia em mim", nem a máquina aceita isso de outra máquina.

## Ferramentas que entraram, e as que ficaram no canto

- **MCP `local-llm` no Claude Code.** Eu perguntei se valia ter o modelo local à mão para trabalho mecânico em arquivos grandes (resumir, extrair, filtrar), com o conteúdo ficando na máquina. No teste, ele resumiu um log de benchmark de 25 KB em 41 segundos (contando a subida do servidor), sem o Claude ler o arquivo, e todos os números conferidos por amostragem batiam, inclusive frações escondidas em linhas de progresso. O ponto fraco: interpretação rasa (chamou de "degradação" o que era só prompt pequeno). Entrou no workflow para extração, nunca para decisão, e o que for para texto público ou decisão é conferido.
- **`claude-local` isolado da memória compartilhada.** O modelo local, rodando no Claude Code, tentou gravar sozinho na memória de longo prazo que os agentes principais leem como confiável. Agora ele roda com configuração própria, sem acesso a ela. Um modelo pequeno não deve escrever no contexto em que os outros confiam.
- **Os scripts espalhados.** O atalho do servidor local, o `claude-local`, o MCP, os runners e os checks da bateria ficaram espalhados pela máquina. Só o que for reutilizável vai para o [repositório do workflow](/posts/ai-workflow-repo/), senão a bagunça vai para lá.

## A primeira mudança feita só com números

Com os resultados na mão, o orquestrador calculou o custo total de cada opção, por rodada de 14 tarefas, somando o dinheiro e o tempo de um dev sênior. **As premissas são assumidas, não medidas, e estão declaradas:** 20 minutos de retrabalho por entrega aceita (o meio da faixa das revisões às cegas, igual para todos, porque as diferenças de revisão são ruído) e de 30 a 120 minutos para o dev terminar cada tarefa que o agente não entregou.

| Quem | Entregas aceitas | Minutos de dev | Dinheiro |
|---|---|---|---|
| Haiku 5.5 | 14 | 280 | US$ 0,47 |
| Sonnet 5.5 | 13 | 290 a 380 | US$ 5,15 |
| pi + Qwen4 local | 10,5 | 315 a 630 | 0 |
| OpenCode + Qwen4 local | 6,5 | 355 a 1.030 | 0 |
| claude-local + Qwen4 local | 4,5 | 375 a 1.230 | 0 |

**O tempo do dev domina o custo.** Rodar local para economizar US$ 0,47 por rodada custa de 35 a 350 minutos a mais de dev. E o modelo mais caro não entregou mais. O argumento do modelo local, então, não pode ser dinheiro contra o Haiku: tem que ser privacidade, volume sem limite de assinatura, trabalho offline ou um laboratório.

Eu li os números e aprovei. A tabela de roteamento da regra global de orquestração mudou assim:

| Modelo | v1 | v2 |
|---|---|---|
| Opus | Orquestra, decide, divide, revisa | Igual |
| Sonnet | Código com especificação fechada | Código que mexe em autorização, visibilidade, multitenancy ou segurança; e quando o Haiku falhar na mesma tarefa |
| Haiku | Tarefa mecânica, sem decisão | **Código com especificação fechada (o novo padrão)** e tarefa mecânica. Sempre com revisão, com foco em escopo e permissões, por causa do caso do Director |
| Fable | Com cautela: revisão independente em ponto crítico | Igual |
| Qwen4 local (MCP) | — | Extração e resumo mecânico de arquivos locais grandes |
| Qwen4 local codando | — | Só pelo pi, em tarefa curta ou offline. Nunca com OpenCode ou Claude Code como harness dele |

**Os limites dessa evidência:** 14 tarefas em 3 linguagens, 2 rodadas por harness, revisão em 3 a 5 tarefas, premissas de retrabalho assumidas e uma coluna justa que depende da nossa classificação dos defeitos do juiz. É pouco para uma verdade universal, e suficiente para uma regra do meu workflow, que pode ser revista com a próxima medição. Por isso a próxima bateria já tem uma lista de melhorias que saíram dos tropeços desta: validar o gabarito com uma rodada-piloto barata, parar de punir boa prática, mais rodadas para tratar o ruído como dado, e cada requisição ao servidor marcada com harness e tarefa.

A pergunta deixou de ser "qual modelo é melhor?" e virou "qual combinação serve para qual trabalho, e quanto ela custa de verdade?".

## O diff da v1 para a v2

A v1 terminou com sete itens que o próprio teammate achou que faltavam. Onde cada um está:

| Item da v1 | Estado na v2 |
|---|---|
| 1. Regra que depende de memória vira portão automático | **Aberto.** O juiz da bateria é um portão automático, mas nos meus projetos ainda não existe |
| 2. Medir se o teste pega bug | **Medido e provado na bateria** (mutação ≥ 80% com Mull, mutmut e Stryker.NET). Virar portão nos projetos ainda falta |
| 3. Regra para conferir relatório de subagente | **Feito na prática:** a cadeia de conferência acima, com revisão às cegas por modelo diferente |
| 4. Ninguém mede tokens | **Medido à mão** (a contagem deste post, e o vazamento achado por ela). Um monitor automático é a próxima ideia |
| 5. A IA local não tem papel | **Resolvido com números:** MCP para extração e o pi para tarefa curta ou offline, e onde ela não entra |
| 6. O fim da issue depende de memória | **Aberto** |
| 7. O workflow não é versionado | **Resolvido** no [post do repositório](/posts/ai-workflow-repo/) |

## E agora?

Dois posts saem deste experimento. O próximo é o do modelo local no Linux de ponta a ponta: kernel, Mesa, o disco certo, o clock da GPU e a queda da interface gráfica com a GPU no máximo. Depois, talvez, um sobre como montar um benchmark de agentes que dê para confiar, com todos os tropeços do juiz.

O que fica desta v2 é o critério, que serve para qualquer um: escolha o modelo e o harness pelo tipo de trabalho, meça o custo total com o seu tempo incluído, revise sempre, e só mude a regra quando tiver o número na mão.
