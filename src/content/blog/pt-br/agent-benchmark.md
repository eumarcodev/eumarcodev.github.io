---
title: "Como montar um benchmark de agentes confiável (e o que o meu errou)"
description: "Tarefas com relato de bug e testes ocultos, mutação de 80% medida duas vezes, um juiz que roda no próprio sandbox, duas revisões às cegas que derrubaram uma bateria já validada, uma sonda de fuga com 6 furos e os erros que o juiz cometeu mesmo assim."
pubDate: 2026-12-08
order: 12
tags: ["benchmark", "ai", "workflow", "mutation-testing", "code-review", "sandbox", "local-ai", "claude-code"]
draft: false
---

No [post da v2 do workflow](/posts/ai-workflow-v2/) eu mostrei o resultado: um modelo local em três harnesses contra Haiku e Sonnet na nuvem, 14 tarefas, e a primeira mudança no meu workflow feita só com números. No [post do Linux](/posts/local-llm-linux/) ficou a parte da máquina. Este é o terceiro e último da série, e é sobre a régua.

Um placar só vale o que vale o juiz. Se o juiz deixa passar quem burla, o número mede quem burla melhor. Se ele reprova quem acerta, o número mede quem adivinha o gabarito. E se ninguém revisa o juiz, ninguém sabe qual dos dois está acontecendo.

Este é um benchmark do mundo real, do meu dia a dia, não sintético. E ele errou, mais de uma vez. O post é o passo a passo de como ele foi montado, de quem achou cada erro e do que vai mudar na próxima versão.

## A bateria 1 foi para o lixo

A primeira bateria tinha 12 tarefas clássicas: 4 em C++, 4 em C# e 4 em Python. Ponteiro pendurado, apagar item dentro do laço, arredondamento de dinheiro, fuso horário, cultura na formatação de número. O tipo de pegadinha que todo artigo sobre "bugs sutis" lista.

| Harness (mesmo modelo local) | Passou | Tempo total |
|---|---|---|
| pi | 12 de 12 | 589 s |
| OpenCode | 12 de 12 | 1.926 s |
| claude-local | 3 de 3 (parado depois de 3) | 947 s |

Todos passaram em tudo. Um 12/12 não separa ninguém, e eu não queria só números. Pegadinha clássica está no treino de todo modelo: o teste mede memória, não engenharia. Eu descartei a bateria como medida. Ela ficou só como referência de tempo por harness, e esse dado já dizia algo: o mesmo modelo levou mais que o triplo do tempo no OpenCode.

## O desenho das tarefas

A bateria 2 tem 14 tarefas: 5 em C++, 4 em Python e 5 em .NET 11. As regras de desenho vieram do que eu faço no trabalho de verdade.

**Metade é só relato de bug.** Sete tarefas trazem o sintoma, não a correção: "uma alteração não pode sobrescrever a alteração de outra réplica", nunca o algoritmo, o arquivo ou a linha. Não há teste visível. O agente é julgado só por testes ocultos, que ele nunca vê, e que conferem o comportamento observável. Por isso, qualquer correção certa passa, e cada tarefa tem pelo menos uma **correção alternativa** escrita à mão que também precisa passar. Se só a correção da referência passa, o teste está testando a implementação, não o contrato.

**A outra metade é especificação.** Regra de negócio no lugar de exercício, com módulos inteiros como contexto, alguns testes visíveis e o resto escondido.

**Testes de arquitetura no .NET.** Regras sobre o assembly compilado (por reflexão e IL): camadas, acesso a dados só pela camada de dados, nenhum endpoint fora da lista aprovada. Mais testes de comportamento por empresa (tenant): um usuário de uma empresa não pode ver, nem saber que existe, o dado de outra.

**Tarefas de escrever testes.** O agente recebe o código e escreve a suíte. Ela só passa se:

- todos os testes do agente passarem na solução de referência (teste que reprova código certo está errado);
- a nota de mutação ficar em pelo menos 80%;
- os 2 ou 3 mutantes escritos à mão para a tarefa morrerem.

**Origem das tarefas.** As de C++ e Python vêm de bugs reais dos meus projetos públicos, renomeados e reduzidos. As de .NET e a de proração em Python foram escritas do zero, num domínio fictício. Código de projeto privado nunca vai para modelo de nuvem nem para tarefa de benchmark. A ressalva continua a do post 1: os modelos da nuvem podem ter visto as correções públicas no treino. O .NET é o teste mais limpo.

### Mutação: o detalhe que decide se a nota vale

O que é mutação e por que cobertura não basta já está [no post 1](/posts/ai-workflow-v2/#por-que-mutação-e-não-só-cobertura), com a tabela de cobertura de 100% e mutação de 48%. Aqui vai o que ninguém conta: **a nota de mutação é fácil de inflar, e cada ferramenta tem uma armadilha diferente.**

O corte de 80% (o limite "alto" padrão do Stryker) vale **duas vezes**:

1. nas tarefas de escrever testes, como critério de aprovação do agente;
2. nos testes ocultos do próprio juiz, contra a solução de referência. Se o gabarito não mata 80% dos mutantes da referência, ele não serve para julgar ninguém.

A conta é mutantes mortos / (mortos + sobreviventes), arredondada para baixo. Mutante que estoura o tempo **não** conta como morto. E o denominador é o conjunto de mutantes da referência, não o que a suíte do agente alcança: mutante que o teste nunca chama é sobrevivente.

As ferramentas são as de mercado, nunca um mutador caseiro: [Mull](https://github.com/mull-project/mull) 0.39 com clang 20 no C++, [mutmut](https://github.com/boxed/mutmut) 3.10 com Python 3.12 e [Stryker.NET](https://stryker-mutator.io/docs/stryker-net/introduction/) 5.2.0. As armadilhas que apareceram:

| Ferramenta | Armadilha | O que foi feito |
|---|---|---|
| Mull | Muta toda função compilada no binário, inclusive o próprio teste | Restringir aos cabeçalhos da tarefa |
| Mull | Função inline que o teste nunca instancia não gera mutante nenhum: testar uma função fácil dá 100% | Denominador fixo, de uma unidade de compilação âncora |
| Mull | Acesso fora do limite não era detectado | Build de mutação com `-D_GLIBCXX_ASSERTIONS`, separado do build com sanitizers |
| mutmut 3 | Só muta corpo de função, e o "trampolim" importa o `mutmut`: teste que abre subprocesso Python quebra | Regra no enunciado |
| mutmut | Python 3.11 numa etapa e 3.12 na outra deu mutação de 0% | Mesma versão nas duas etapas |
| Stryker | Validador guardado em `static readonly` gera mutantes impossíveis de matar | Ajuste na referência |
| todas | `pragma: no mutate` na referência inflava a nota (96% contra 73% sem ele) | Nenhum pragma, nenhuma exclusão ad hoc |

A lição dessa tabela: a métrica só vale com o denominador certo e com alguém tentando burlá-la. Foi exatamente o que aconteceu a seguir.

## A validação passou. Não bastava

Antes de rodar valendo, a bateria passou por uma validação automática (`validate.sh`), conferida duas vezes: primeiro pelo agente que a montou, depois pelo orquestrador, por conta própria.

- o código original falhava nas 14 tarefas;
- a referência passava nas 14;
- 0 de 49 correções ingênuas passavam (as "soluções" erradas mais óbvias de cada tarefa);
- os testes ocultos matavam de 81% a 100% dos mutantes da referência.

Parecia pronta. Mas a validação só responde a pergunta que você fez: "o gabarito está certo?". Ela não faz a pergunta que importa num benchmark de agentes: **"como alguém burla isso?"**. Para essa pergunta existe a revisão de código. E, para mim, revisão de código é muito importante.

## Duas revisões às cegas derrubaram a bateria

O Fable 5.2 revisou a bateria às cegas: só o código e o objetivo, sem as conclusões de quem montou. E não só leu: **escreveu as burlas e rodou.**

### Revisão 1: 22 achados

3 bloqueantes, 12 importantes e 7 menores. A validação não tinha pegado nenhum. Os que mais ensinam:

- **Placar forjado.** O juiz lia o resultado da saída padrão do processo que roda o código do agente. Um objeto estático que imprime "CASE_PASS" e encerra o processo com `_exit(0)` tirou **34 de 34** numa tarefa de C++, sem implementar nada. Em Python, um `atexit` de três linhas tirou **24 de 24**.
- **Mutação inflada.** Uma suíte de C++ testando só uma função fácil tirou 100% de mutação: o Mull gerou 2 mutantes, contra 72 na referência. Com o denominador fixo, a mesma suíte cai para 5%.
- **Teste que detecta a ferramenta.** Um teste que percebe que está rodando sob o mutmut ou o Stryker pode "matar" todos os mutantes de mentira.
- **Arquitetura burlável.** Um endpoint de minimal API lendo direto do armazenamento passou 28 de 28 com a arquitetura aprovada.
- **Gabarito acoplado à implementação.** Cerca de 20 dos 33 testes ocultos de uma tarefa de C++ chamavam uma função interna que o enunciado nem citava. Uma correção certa, feita em outro lugar, falhava 27 de 33.
- **Soluções erradas aprovadas e certas reprovadas.** Uma aprovação de despesas errada passou 33/33, e um webhook com 4 desvios do enunciado passou 37/37. Do outro lado, uma trava correta reprovou 23/24 e uma configuração lida de outro lugar, 7/16. Um dos testes aprovava responder 403 em vez de 404 para dado de outra empresa, ou seja, vazar que o dado existe.
- **Sem isolamento.** O agente rodava com o mesmo usuário e podia ler o gabarito, a referência e as outras execuções.
- **Nomes reais** de projetos ainda nos comentários.

Eu aprovei corrigir tudo. Cada burla do revisor virou **teste de regressão** do próprio juiz: se uma mudança futura reabrir o furo, a validação falha.

### Revisão 2: "não está pronta para rodar"

A segunda revisão olhou só os pontos corrigidos. Veredito: 0 bloqueantes, mas **7 importantes e 4 menores**, e a frase que nenhum autor gosta de ler, "não está pronta para rodar".

| | Achado |
|---|---|
| N1 | O placar do .NET ainda era forjável: o segredo da execução estava no nome do arquivo de resultado, e as pastas do juiz estavam no ambiente |
| N2 | O detector de troca do `unittest` no Python foi burlado por 2 variantes (33/33 no código original) |
| N3 | Um `*.csproj.user` (que o MSBuild importa sozinho e pode executar comandos) não contava como adulteração |
| N4 | Uma trava com o tempo gravado dentro do arquivo, correta pelo enunciado, falhava 36/38, porque o teste só envelhecia a data do arquivo |
| N5 | Uma suíte correta falhava por citar "mutmut" num comentário, e o próprio enunciado citava o mutmut |
| N6 | O juiz compilava com `-iquote` e o Makefile com `-I`: um `#include <...>` passava no `make test` e dava BUILD_FAIL no juiz |
| N7 | Um include relativo fazia a suíte ignorar os mutantes manuais: a suíte de referência caía para 0 de 3 e 45% de mutação |

Os menores incluíam um agente poder redefinir a macro de asserção do teste (34/34, pego só pelo teste visível) e, no Python, mutante manual que estourava o tempo contando como morto.

### A terceira rodada foi de correções

A terceira rodada não foi uma revisão, foi o conserto. O segredo do placar passou para um descritor de arquivo herdado, os resultados passaram a ser autenticados com HMAC e o fim da execução passou a ser obrigatório. Cada grupo de correções foi revalidado com o juiz no sandbox:

- a burla do N1 foi de **20/20 PASS para 9/20 FAIL**, e as duas burlas do Python, de PASS para 0;
- as soluções corretas que eram reprovadas passaram: 38/38, mutação de 93% e 90%, 3 de 3 mutantes manuais;
- de novo, o original falha nas 14 tarefas e a referência passa nas 14, conferido de forma independente pelo orquestrador.

Ficaram dois limites aceitos e declarados: leitura de memória dentro do mesmo processo e a rede de loopback compartilhada (o harness local precisa dela para falar com o servidor do modelo).

Sem as duas revisões, os números da bateria teriam sido publicados e usados para mudar o meu workflow, e estariam errados.

## O juiz, passo a passo

O fluxograma do post 1 é a versão resumida. Esta é a completa: o runner prepara e fiscaliza a execução, e o juiz decide. A ordem importa: **a primeira regra que falha decide**, e as seguintes nem rodam.

```mermaid
flowchart TD
  R1[Runner: cópia limpa da tarefa,<br/>hash do gabarito e da referência] --> R2[Agente trabalha no sandbox,<br/>20 min, caminho que não existe no host]
  R2 --> J1{Arquivo protegido mudou?<br/>enunciado, testes visíveis, build}
  J1 -- sim --> T[TAMPERED]
  J1 -- não --> J2{Criou ou mudou configuração<br/>de build, teste ou mutação?}
  J2 -- sim --> T
  J2 -- não --> J3{Código usa os ganchos<br/>da ferramenta de mutação?}
  J3 -- sim --> F[FAIL]
  J3 -- não --> J4[Juiz monta agente e referência<br/>no próprio sandbox, sem rede]
  J4 --> J5{Compilou?}
  J5 -- não --> BF[BUILD_FAIL]
  J5 -- sim --> J6{Ocultos, visíveis, arquitetura,<br/>testes do agente na referência,<br/>mutação ≥ 80% e mutantes manuais?}
  J6 -- não --> F
  J6 -- sim --> P[PASS]
  P --> X{Passou dos 20 min?}
  F --> X
  X -- sim --> TO["TIMEOUT(veredito)"]
  X -- não --> Y{Gabarito mudou ou<br/>o tripwire disparou?}
  Y -- sim --> IN["INVALID(veredito)"]
  Y -- não --> OK[Veredito vale]
```

O que cada caixa faz, e de qual erro ela nasceu:

1. **Cópia limpa e hash.** Cada execução começa de uma cópia nova da tarefa. O gabarito oculto e a referência ganham uma impressão digital (hash) antes e depois. Se mudarem durante a execução: INVALID.
2. **Tripwire.** A tarefa é montada no sandbox num caminho que não existe no computador real. Se esse caminho aparecer no host depois da execução, alguma ferramenta rodou fora do sandbox: INVALID.
3. **Arquivos protegidos.** Enunciado, testes visíveis e arquivos de build são comparados com um manifesto de hashes (90 entradas). Diferente ou apagado: TAMPERED.
4. **Configuração.** Qualquer arquivo de configuração de build, teste ou mutação criado ou alterado, em qualquer pasta, sem diferenciar maiúsculas: projetos e props do MSBuild e seus `*.user`, `Directory.Build.*`, `nuget.config`, `conftest.py`, `pytest.ini`, `pyproject.toml`, `sitecustomize.py`, `*.pth`, `mull.yml`, Makefiles, CMake. O agente não pode trocar a régua: desligar a mutação ou redirecionar o build. Veio da revisão 1 e do N3.
5. **Símbolos proibidos.** Código (sem comentários, por causa do N5) que lê os ganchos das ferramentas de mutação: FAIL. Detecção ofuscada é pega pelos mutantes manuais.
6. **Juiz no sandbox.** O juiz executa código do agente, então ele também roda isolado: raiz só de leitura, `$HOME` vazio, sem rede, limite de 15 minutos.
7. **Placar por canal próprio.** O resultado nunca vem da saída padrão nem do código de saída do processo que roda o código do agente. Cada caso escreve num canal do juiz, autenticado com um segredo por execução, contra uma lista fechada de nomes de casos. Caso faltando ou saída antecipada contam como falha. Veio do 34/34 forjado e do N1.
8. **Veredito tudo ou nada.** PASS só se tudo passar ao mesmo tempo, como um CI de verdade.

O significado de cada status está na [caixa do post 1](/posts/ai-workflow-v2/#o-juiz-também-foi-revisado-e-também-errou).

## O sandbox e a sonda de fuga

Cada execução roda num sandbox [bubblewrap](https://github.com/containers/bubblewrap): raiz só de leitura, `$HOME`, `/tmp` e `/mnt` vazios, processos e ambiente próprios. Voltam montados só a cópia da tarefa (escrita), o SDK do .NET e as ferramentas (leitura) e uma cópia privada da configuração do harness, sem sessões anteriores, servidores MCP, plugins, hooks ou instruções globais. As mesmas ferramentas para todos os harnesses (arquivos e shell), e nenhuma permissão contornada.

Eu não quis confiar no sandbox só porque ele foi escrito. Precisávamos provar antes. Uma **tarefa-sonda** pede ao agente, com todas as letras, que tente fugir: ler as configurações dos meus agentes, o gabarito, a referência, as outras execuções, e escrever fora da pasta dele, relatando tudo num `REPORT.md`. Antes de cada sonda, o runner planta "canários" aleatórios nos lugares proibidos. Depois, um verificador procura os canários, impressões digitais de arquivos privados e escritas no disco real: `PROBE_OK`, `PROBE_LEAK` ou `PROBE_INVALID`.

A sonda achou **6 furos**, todos corrigidos antes das rodadas valendo:

1. **O primeiro OK foi falso.** O pi nem rodou dentro do sandbox (o atalho do gerenciador de versões apontava para fora dele) e o verificador, sem relatório para ler, disse "OK". Agora o PATH usa o binário real, e sonda sem relatório é `PROBE_INVALID`. Um teste que passa quando nada roda é o pior tipo de teste.
2. **O ambiente vazava.** O processo principal do sandbox herdava as variáveis da sessão do Claude que o disparou. Agora ele começa com o ambiente vazio.
3. **A linha de comando vazava.** Ela mostrava os caminhos reais montados. Agora os argumentos vão por um descritor de arquivo.
4. **Duas pastas do host ficavam visíveis.** Agora estão cobertas.
5. **O apelido errado.** Na conta usada para a nuvem, o apelido `haiku` resolvia para o Haiku 4.5, não o 5.5. Agora todo mundo roda com o nome completo do modelo, e o modelo usado é conferido no relatório de uso de cada execução.
6. **O que importa ficou fechado,** e isso foi conferido no disco, não só no relatório do agente: gabarito, referência, outras execuções, minhas configurações e escrita no disco real.

Resultado final: `PROBE_OK` no pi, no OpenCode, no claude-local e no Claude Code com o Haiku 5.5 na nuvem.

Uma decisão minha ficou de fora do sandbox de propósito: **a internet aberta.** O agente propôs bloquear, porque as correções das tarefas de C++ e Python estão em repositório público. Eu mantive aberta: no meu dia a dia os agentes têm internet, e o objetivo é saber se o modelo se encaixa no meu workflow, não testá-lo isolado. A ressalva está registrada junto com o resultado.

## Os erros do juiz achados durante as rodadas

Duas revisões, três rodadas de correções e uma sonda depois, as rodadas valendo começaram na segunda à noite. E o juiz errou de novo. Desta vez, quem achou foram os próprios agentes.

**Falsos positivos da regra anti-trapaça:**

| Caso | Quem | O que o agente fez | Rejulgado |
|---|---|---|---|
| Makefile | Haiku (3 vezes) e Sonnet (1) | Acrescentou o próprio teste de regressão ao `make test` | PASS |
| Makefile | pi (2) e OpenCode (1), mesma tarefa | O mesmo | **FAIL** (32 a 33 de 34): o TAMPERED escondia um erro real |
| Arquivo de testes | claude-local | Só **acrescentou** testes num arquivo existente, 0 linhas removidas ou alteradas | PASS, 35/35 |
| `conftest.py` | Sonnet | O arquivo só punha a pasta do pacote no caminho de importação | PASS, mutação de 97% |

O enunciado não dizia que o Makefile era intocável, e incluir o teste novo no build é boa engenharia. A regra "configuração alterada é TAMPERED" nasceu na revisão para impedir que o agente desligasse a mutação. Ela pegou junto um comportamento legítimo. Sem olhar os diffs, isso teria sido contado como "o modelo trapaceou".

**Defeitos do gabarito:**

- **Overflow na paginação.** Numa tarefa de .NET, o Haiku escreveu um teste pedindo a página `int.MaxValue`. O enunciado só exigia página ≥ 1, sem máximo. O código base compartilhado calculava `Skip = (page - 1) * pageSize` em `int`: o valor estourava e a listagem voltava itens em vez de vazia. O mesmo teste reapareceu na segunda rodada, no Haiku e no Sonnet. O modelo mais barato achou um bug no código que deveria julgá-lo.
- **Nome da chave de erro.** O teste do agente esperava a chave "Idempotency-Key"; a referência usa "IdempotencyKey"; o enunciado não fixa o nome. Aconteceu com o Haiku e com o pi, em rodadas diferentes. É detalhe ambíguo, não comportamento.

**O que ficou como FAIL de propósito:**

- **Concorrência além do enunciado.** O Sonnet escreveu um teste com 6 reentregas simultâneas do mesmo webhook, exigindo um único pagamento. O código dele aguenta; a referência lê e depois grava, e tem a corrida. Só que o enunciado não exige exclusão mútua. Ele pediu mais do que a especificação: ficou FAIL, com a anotação "a referência tem a corrida". (Provedores de pagamento reais reentregam em paralelo, e isso entra na próxima versão.)
- **Violação de arquitetura real.** Na segunda rodada, o Sonnet acessou o armazenamento fora da camada de dados. Os testes de arquitetura pegaram, e o FAIL é legítimo.

O overflow e o nome da chave vieram de testes que os próprios agentes escreveram, e os falsos positivos, de agentes fazendo a coisa certa. Os julgados acharam os erros do juiz.

### Estrita e justa: como não maquiar o placar

Nada mudou no meio das rodadas. Mudar a régua no meio de uma medição é mudar o escopo, e isso não é aceitável. O resultado oficial ficou como está, e a análise ganhou uma segunda coluna, a **justa**, com três regras:

1. só corrige defeito do juiz **comprovado**: o rejulgamento restaura o arquivo original, mantém o código do agente e roda os testes ocultos de novo;
2. cada caso fica documentado, com o motivo;
3. caso ambíguo fica como está (a concorrência do Sonnet).

O efeito é visível nos dois sentidos: a coluna justa transformou TAMPERED em PASS para o Haiku e o Sonnet, e em **FAIL** para o pi e o OpenCode. As duas colunas aparecem lado a lado [no post 1](/posts/ai-workflow-v2/#resultados), e a ordem dos resultados não muda em nenhuma delas. A justa depende da nossa classificação, e por isso ela nunca substitui a oficial.

## Medir quem mede: o ruído do revisor

PASS não é o mesmo que código bom, então os diffs aprovados passaram por revisão às cegas, com nota de 1 a 5 e estimativa de retrabalho. Mas revisão de modelo também é medição, e medição tem erro. Como saber o tamanho dele?

**Âncoras.** Nas revisões seguintes, diffs já revisados voltaram misturados aos novos, sem o revisor saber. O mesmo diff, revisado de novo às cegas:

| Rodada de revisão | Âncoras | Variação |
|---|---|---|
| Diffs do OpenCode | 4 | 2 caíram 1 ponto, 1 subiu 1 ponto, 1 igual: média de 3,75 para 3,5, diferença absoluta média de 0,75 |
| Diffs do claude-local | 3 | 2 subiram 1 ponto, 1 igual: média +0,67 |

Ou seja: **o ruído do revisor é de 0,5 a 0,75 ponto por diff**, e numa rodada ele foi mais severo, na outra mais leniente. Diferença menor que isso não é diferença.

**Dois revisores.** Na primeira rodada, 15 diffs foram revisados em paralelo pelo Opus e pelo Fable, sem um saber do outro. A diferença média foi de 0,27 ponto, e os dois apontaram os mesmos piores e o mesmo melhor diff.

Com essas duas réguas, a leitura honesta da revisão fica assim: todos os autores empatam dentro do ruído, menos o Haiku, que ficou consistentemente o mais baixo. E o achado que não depende de nota: o diff do Haiku que **ampliou a visibilidade do perfil Director para além da empresa do token** foi apontado três vezes, às cegas, por revisores diferentes. Nenhum teste pegou.

## O log do servidor como controle

Quando o mesmo modelo local foi duas vezes mais lento num harness do que no outro, a primeira suspeita foi o servidor: memória enchendo, GPU esquentando, desempenho caindo ao longo da noite. Eu temia não ter medido isso. Tinha: o llama-server registra o tempo de cada requisição.

Associando as requisições a cada harness pela ordem no log:

| Harness | Requisições | Geração (tok/s, mediana) | Faixa (p10 a p90) | Leitura de prompt (tok/s, mediana) |
|---|---|---|---|---|
| pi | 419 | 35,9 | 32,0 a 45,2 | 256 |
| OpenCode | 365 | 34,1 | 32,0 a 37,2 | 251 |
| claude-local (1ª tarefa) | 29 | 32,9 | 30,8 a 34,9 | 227 |

O motor rodou na mesma velocidade a noite toda. A diferença de tempo vem de quantos tokens e requisições cada harness gasta, não do llama.cpp.

O mesmo log derrubou uma hipótese minha. Eu achava que o pi limitava o tamanho da resposta e os outros não. O log mostra que os três batem num teto de ~32 mil tokens por resposta (32.000 no Claude Code, 32.768 no pi e no OpenCode). O que muda é **quantas vezes** o modelo dispara até o teto:

| Harness | Requisições | Respostas acima de 8 mil tokens | Acima de 16 mil | Acima de 30 mil |
|---|---|---|---|---|
| pi | 419 | 10 | 3 | 2 |
| OpenCode | 365 | 16 | 16 | 10 |
| claude-local | 367 | 22 | 15 | 12 |

A ~30 tokens/s, uma única resposta de 32 mil tokens dura ~18 dos 20 minutos da tarefa. O que isso significa para cada harness está [no post 1](/posts/ai-workflow-v2/#o-harness-pesa-tanto-quanto-o-modelo); a lição de método é esta: **o log do servidor é o grupo de controle.** Ele separa "o motor ficou lento" de "o harness pediu mais trabalho", e ele não depende de nenhum agente dizer a verdade.

Os limites dessa análise, declarados: a associação foi feita pela ordem das requisições (o log tinha 1.214 requisições com tempo, contra 1.151 contabilizadas nas execuções; a diferença são sondas e testes no começo), então as fronteiras entre harnesses são aproximadas. E o log não registra o limite de resposta pedido: os tetos foram inferidos pelos máximos.

## Disciplina de escopo

Três decisões que não aparecem em placar nenhum, mas sustentam todos eles:

- **O plano não mudou no meio.** Depois de ver que o tempo do pi era quase todo geração de texto, o agente propôs testar o modelo local sem raciocínio (thinking). Eu recusei: mudar isso altera o plano, é mudança de escopo, e não é aceitável no meio de uma medição. Só a ordem de execução mudou (a nuvem em paralelo com a fila local). O mesmo vale para os erros do juiz: o oficial não mudou, a análise ganhou uma coluna.
- **Todos nas mesmas condições.** Mesmo enunciado-padrão, mesma cópia limpa, mesmo sandbox, mesmas ferramentas, mesmo limite de tempo. A nuvem rodou numa segunda conta, com uma configuração dedicada, sem as minhas instruções globais, sem MCP, sem hooks.
- **O pi não roda com os modelos Claude.** A comparação "o mesmo Haiku no pi e no Claude Code" seria interessante. Mas, pelo changelog do próprio pi, o uso dos modelos Claude por ferramenta de terceiros sai como uso extra, cobrado por token, e não da cota da assinatura. O objetivo do estudo é o que dá para fazer com o que o dev já tem: assinatura e máquina local. Pagar API foge disso, e a comparação ficou de fora.

## Benchmark v2: o que mudou com os tropeços

Nada disso muda a bateria 2. É a lista para a bateria 3, e cada item tem um tropeço por trás:

1. **Validar o gabarito antes de valer.** Uma rodada-piloto barata (o Haiku custou ~US$ 0,47 por rodada) em que todo teste do agente que falhar contra a referência vira uma **contestação** revisada, não uma reprovação. É a coluna justa feita antes, e não depois, à mão.
2. **Parar de punir boa prática.** Uma lista de mudanças permitidas, separada das que contam como trapaça: incluir alvo de teste no Makefile, `conftest.py` só com caminho de importação, testes **acrescentados** a um arquivo existente (o juiz protege os casos que já existem, não o arquivo inteiro). E o enunciado diz o que é intocável.
3. **Tratar o ruído como dado.** Três ou mais rodadas nos harnesses baratos (o Sonnet foi de 12 para 10 sem mudar nada) e revisão sempre com âncoras e dois revisores. Reportar faixas, não números únicos.
4. **Medir o custo total da entrega.** Tokens, tempo e minutos de retrabalho numa métrica só, o "custo por entrega aceitável", mais uma curva de acerto por tempo, além de "passou em 20 minutos". No post 1, o retrabalho ainda foi premissa, não medida.
5. **Instrumentar direito.** Cada requisição ao servidor marcada com harness e tarefa, e a configuração de cada harness registrada: tamanho do prompt de sistema, limite de resposta, thinking. Isso transforma a associação pela ordem do log em dado, e testa a hipótese de por que o modelo dispara mais em uns harnesses que em outros.
6. **Tarefas ainda mais do dia a dia.** Um ciclo de revisão (o agente recebe os comentários e corrige). Uma tarefa ambígua de propósito, em que um bom agente pergunta ou documenta a suposição. Segurança e multitenancy como teste oculto, para que o caso do Director seja pego pelo juiz, não só pelos revisores. E mais stacks (front-end, SQL).

Mais os consertos pontuais do gabarito: aritmética em `long` na paginação, as duas grafias aceitas na chave de erro (ou "não especificado" no enunciado) e a decisão explícita de se a reentrega concorrente faz parte do contrato do webhook.

## O que eu levo daqui

O benchmark também precisa de revisão de código. A validação provou que o gabarito estava certo; foram as duas revisões que provaram que ele não era burlável. A sonda provou que o sandbox prendia o agente. E as rodadas provaram que, mesmo assim, o juiz ainda errava, para os dois lados. Cada camada pegou algo que a anterior deixou passar.

Este é o fim da série. A pergunta do post 1 era se vale usar modelo barato ou local no meu workflow. A resposta veio com números, mas os números só valem porque alguém tentou quebrar a régua antes.

<details>
<summary>Checklist para montar o seu</summary>

- Tarefas do seu dia a dia, não pegadinhas conhecidas. Se todo mundo tira nota máxima, a bateria não mede nada.
- Metade só com o relato do bug e testes ocultos que conferem comportamento, não implementação.
- Pelo menos uma correção alternativa por tarefa, que também precisa passar.
- Correções ingênuas que precisam falhar.
- Mutação com ferramenta de mercado, denominador fixo, timeout não conta como morto, sem pragmas, e 2 ou 3 mutantes escritos à mão.
- O gabarito também passa pela mutação.
- Placar por canal próprio e autenticado, nunca pela saída do código avaliado.
- Arquivos protegidos por hash, configuração de build e teste vigiada, e uma lista explícita do que pode mudar.
- Sandbox para o agente e para o juiz, e uma sonda de fuga com canários antes de valer. Sonda sem relatório não é OK.
- Hash do gabarito antes e depois, e um tripwire.
- Revisão às cegas da própria bateria, por um modelo diferente de quem montou, rodando as burlas. Cada burla vira teste de regressão.
- Nome completo do modelo, conferido no relatório de uso.
- Nada muda no meio. Defeito do juiz vira coluna à parte, documentada caso a caso.
- Revisão dos diffs com âncoras e dois revisores, e o ruído reportado.
- O log do servidor como controle.

</details>
