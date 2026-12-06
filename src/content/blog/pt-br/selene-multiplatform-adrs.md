---
title: "O Selene vai virar multiplataforma, e eu parei antes de sair correndo"
description: "Um comentário pedindo o Selene no ROG Ally X virou um spike que funcionou em uma noite, e depois uma decisão de fazer direito: um cliente multiplataforma, 14 ADRs, C++23, Google C++ Style Guide, warnings como erro, cobertura e teste de mutação. O caminho todo, com os números e a revisão do Fable."
pubDate: 2026-12-06
order: 9
tags: ["selene", "helios", "multiplatform", "adr", "cpp", "qt", "architecture", "open-source", "ai", "workflow"]
draft: false
---

Um comentário, um café, alguns milhares de tokens, e cá estamos: Helios e Selene de novo.

Alguém comentou no [vídeo do Viktor](/posts/helios-selene/#o-vídeo) perguntando quando sairia o Selene para Windows. A pessoa queria usar num **ROG Ally X**, o portátil da ASUS que roda Windows. Achei interessante: é o tipo de pedido que mostra que o projeto está tomando forma fora da minha casa. O sono foi embora, e o meu GTA VI ficou para depois.

Este post conta o caminho todo, da primeira tentativa rápida até a decisão de transformar o Selene num cliente multiplataforma de verdade. E aproveita para explicar umas coisas que muita gente nunca precisou conhecer: o que é um ADR, para que serve um guia de estilo de código, por que escolher a versão estável de uma linguagem (principalmente de C++) e por que um projeto organizado vale mais do que um projeto rápido.

## O caminho rápido funcionou

Comecei pelo caminho óbvio. Pedi para um agente Opus pesquisar o terreno: o Ally X, o [moonlight-qt](https://github.com/moonlight-stream/moonlight-qt) (o cliente desktop do Moonlight), o Moonlight do Switch e o que o SDL e o Vulkan oferecem em cada plataforma. Depois veio um **spike**.

> **O que é um spike?** É um experimento curto, com prazo e pergunta definidos, feito para aprender e não para entregar. O nome vem do XP (Extreme Programming), e a imagem é a de um prego: um furo estreito e fundo que atravessa o problema de ponta a ponta para ver o que tem do outro lado. O código de um spike é **descartável** por definição: ele responde "isso é possível?", "quanto custa?" ou "onde estão as pedras?", e depois vai para o lixo. O que fica é a resposta. O erro clássico é o contrário: o spike funciona e alguém resolve colocá-lo em produção do jeito que está.

A pergunta era: dá para ter um Selene no Windows rápido? Deu. Um fork do moonlight-qt, compilado aqui, transmitindo do Helios rodando na mesma máquina:

| Item | Resultado |
|---|---|
| Início da sessão | **2,6 s** |
| Decodificação | HEVC por D3D11VA na RX 9070 XT |
| Resolução | 1080p60 |

Com o spike de pé, o Opus escreveu um plano de port e eu mandei para o **Fable** avaliar. No começo eu topei: um repositório novo, o `Selene-Game-Streaming-Desktop`, com o código copiado e as dependências locais.

## E eu parei

Só que, conforme o plano andava, entravam mais forks, mais dependências, mais um repositório para manter. Um repositório por plataforma, cada um com a sua cópia de quase tudo. Funciona no dia um. No dia cem, vira uma colcha de retalhos que ninguém quer costurar.

Parei e falei: vamos revisar isso aí. A pergunta que eu fiz na sessão foi esta:

> "estou achando que estamos pegando muitos repositórios, de muitos lugares, temos as funcionalidades hoje já no Selene Android, porque então não começamos um projeto multiplataforma?"

E logo depois, a frase que virou a régua de tudo que veio a seguir:

> "não é vibecode, é engenharia, se for o caminho fazer em C/C++ fazemos, se for necessário criamos a nossa própria lib moonlight fazemos. não quero gambiarra nem atalhos."

**Não é porque é open source que tem que ser feito correndo.** Eu prezo sempre pela qualidade, e se for demorar mais, que seja para fazer direito. O Opus refez a proposta, eu pedi para o Fable avaliar e discutir com ele, e foram duas rodadas, com réplica e tréplica, até o veredito "aprovar com mudanças".

O fork do moonlight-qt foi **apagado**: o repositório, o clone, o build e até a chave de registro que ele deixou no Windows. Não por desprezo ao moonlight-qt, muito pelo contrário.

Sou muito grato a todo mundo que vem trabalhando nesses projetos de game streaming: Moonlight, Sunshine, Apollo, Artemis. É por causa deles que o Helios e o Selene existem. E é justamente por isso que quero dedicar parte do meu tempo a estudar mais e apoiar ainda mais a comunidade open source, em vez de só empilhar mais um fork.

## A decisão: um cliente, todas as plataformas

O que ficou decidido:

- **Um repositório só para os clientes**, que é o próprio repositório do Selene. Dentro dele, um `core/` em C++, uma camada `platform/` para o que é de cada sistema, e os apps: `apps/android`, `apps/desktop` e, depois, iOS e Switch.
- **O core não conhece o Qt nem o Android.** Ele fica atrás de uma fachada em C, que é a forma mais estável de uma biblioteca conversar com qualquer linguagem: Java pelo JNI no Android, Swift no iOS, C++ no desktop.
- **O mesmo core em todas as plataformas**, sem `#if` de sistema operacional dentro dele. O que muda entre Windows, Linux e Android (decodificador de vídeo, áudio, controle, onde guardar a chave de pareamento) fica em `platform/`.
- **Desktop com QML no Qt 6.12**, só que a superfície do vídeo fica fora da cena do Qt: ela desenha direto na GPU, com menos cópia, e a interface fica por cima.
- **O Android continua com a interface nativa.** A lógica migra para o core aos poucos, módulo a módulo, com teste A/B.

```mermaid
flowchart LR
  subgraph S["Selene (monorepo de clientes)"]
    C["core/ — C++23, sem Qt, fachada C"]
    P["platform/ — vídeo, áudio, input, chave"]
    A["apps/android"]
    D["apps/desktop — QML, Qt 6.12"]
    C --> P
    P --> A
    P --> D
  end
  H["Helios (host)"]
  M["moonlight-common-c"]
  W["pyrowave"]
  M --> C
  W --> C
  H -. "streaming" .- S
```

A regra para um repositório ficar separado ficou escrita: **só quando ele acompanha um upstream ativo ou é usado pelo host e pelo cliente.** Por isso o Helios (que faz merge do Sunshine), o moonlight-common-c e o pyrowave continuam onde estão. E um repositório novo para o Selene foi descartado por um detalhe bem concreto: o número de versão do app no Android é calculado a partir da quantidade de commits, e um repositório novo zeraria esse número. A Play Store recusa versão menor.

## Arrumar a casa antes de construir

Antes de escrever uma linha de arquitetura, arrumei a casa:

- **O ai-memory foi reorganizado.** O workspace de game streaming ficou com 5 escopos, as páginas em português, as duplicatas fundidas e o roteamento corrigido. É de lá que qualquer agente tira o contexto sem eu repetir.
- **Os `CLAUDE.md` ficaram enxutos.** Ficaram só as regras duras e os comandos, e os detalhes foram para o ai-memory: 115 → 55, 77 → 57 e 66 → 55 linhas.

Parece burocracia. Não é. Um agente lê o `CLAUDE.md` inteiro em toda sessão. Se ele tem 115 linhas de detalhe, a regra importante se perde no meio do resto.

## O que é um ADR

ADR é a sigla de *Architecture Decision Record*, ou registro de decisão de arquitetura. É um documento curto, um por decisão, que responde:

- **Contexto:** que problema existe e quais forças estão em jogo.
- **Decisão:** o que foi decidido, escrito como regra.
- **Alternativas consideradas:** o que foi descartado, e por quê.
- **Consequências:** o que fica melhor, o que fica pior.
- **Verificação:** como saber que a decisão está sendo seguida.

Cada ADR tem um status: *Proposed* (escrito, em revisão), *Accepted* (aprovado, vale como regra) ou *Superseded* (substituído por um mais novo, que fica linkado). Um ADR nunca é apagado nem reescrito em silêncio: se a decisão muda, nasce um ADR novo.

Por que isso importa? Porque daqui a seis meses alguém vai perguntar "por que o core não usa Qt?" ou "por que só 64 bits no Android?". Sem ADR, a resposta está na cabeça de alguém, ou numa conversa perdida. Com ADR, está num arquivo, com as alternativas que foram pesadas. Isso vale para quem contribui, vale para mim daqui a um ano, e vale muito para agentes de IA, que não lembram de nada que não esteja escrito.

Os 14 ADRs do Selene, em `docs/adr/`:

| ADR | Decide |
|---|---|
| 0001 | O escopo do monorepo e quando um repositório fica separado |
| 0002 | O trem de release: versão única, RC e estável |
| 0003 | O core em C++ sem Qt, a fachada C, HTTP, TLS e cripto |
| 0004 | CMake em tudo, com presets |
| 0005 | Os toolchains: Clang como compilador principal em todas as plataformas |
| 0006 | Dependências pelo vcpkg, com versão fixa |
| 0007 | Padrão da linguagem, estilo, análise estática e warnings |
| 0008 | A estratégia de testes |
| 0009 | O CI de pull request e o orçamento de tempo dele |
| 0010 | Assinatura, empacotamento e atualização |
| 0011 | Guarda da chave, configuração, idiomas e versão da API do core |
| 0012 | A janela do vídeo e a interface em QML |
| 0013 | O hardware de aceite |
| 0014 | A pilha do desktop |

## Guia de estilo: por que alguém escreve regra para vírgula

Um guia de estilo de código é um conjunto de regras sobre como o código é escrito: nomes, formatação, quais recursos da linguagem podem ser usados e quais não. A ideia não é gosto pessoal. É que **todo o código pareça escrito pela mesma pessoa**, para que quem lê gaste a atenção no que o código faz, não em decifrar o jeito de cada autor.

O Selene segue o [Google C++ Style Guide](https://google.github.io/styleguide/cppguide.html), com uma única exceção, que eu aprovei e que está registrada no ADR 0007: o padrão da linguagem é o C++23, e não o C++20 que o guia pede. Todo o resto vale. Alguns exemplos do que isso significa na prática:

- **Sem exceções de C++.** Erro é valor de retorno, com `std::expected`. Quem chama uma função vê, na assinatura, que ela pode falhar.
- **Sem RTTI, sem módulos, sem extensões não padrão de compilador.**
- **Formatação e regras conferidas por ferramenta** (`clang-format`, `cpplint`, `clang-tidy`) no CI, não na revisão.

## Versão estável da linguagem, e por que C++ é um caso especial

O C++ ganha uma versão nova a cada três anos: C++11, 14, 17, 20, 23. Só que "publicado" não quer dizer "pronto para usar". Cada compilador (Clang, GCC, MSVC) implementa as novidades no seu ritmo, e um projeto que roda em Windows, Linux e Android depende de **três ou mais compiladores** suportando a mesma coisa do mesmo jeito.

Por isso a regra é: **o último padrão estável**, hoje o C++23. O C++26 já tem a parte técnica fechada, mas ainda não terminou o processo de publicação; quando terminar e os toolchains das três plataformas suportarem, a migração vira um ADR novo. Usar o padrão de ponta antes disso é trocar recurso novo por bug de compilador.

O mesmo raciocínio vale para o Qt: o 6.12 é a versão de suporte longo mais recente, e a política de quando subir de versão também ficou num ADR.

E tem a escolha do Clang como compilador principal em todas as plataformas. O motivo é bem prático: a ferramenta de teste de mutação, o Mull, exige Clang.

## Warnings são erros

Warning é o compilador dizendo "isso aqui compila, mas eu acho estranho". Na maioria dos projetos, eles se acumulam até ninguém mais ler. No Selene, **todo warning quebra o build** (`-Werror` / `/WX`).

E a regra que eu fiz questão de deixar escrita: **nunca se procura um jeito de desligar o warning.** Nada de baixar o nível, `#pragma` para esconder ou flag escondida no CMake. Se um dia um warning precisar ficar, vai precisar de uma justificativa excelente, escrita e revisada.

## Testes: cobertura e mutação

Cobertura mede quanto do código os testes executam. O Selene exige **90% de linhas e de ramos** em todo código novo. Só que cobertura alta não prova que o teste presta: dá para executar uma linha sem conferir nada do que ela fez.

É aí que entra o **teste de mutação**. A ferramenta faz pequenas alterações no código (troca um `<` por `<=`, um `+` por `-`, apaga uma chamada) e roda os testes de novo. Se os testes continuam passando com o código errado, aquele "mutante" sobreviveu, e o teste não estava protegendo nada. A nota mínima é **80% dos mutantes mortos**, medida no diff de cada PR.

Dois detalhes que saíram dessa regra:

- O Mull não roda no Windows. Por isso a mutação roda só no Linux, **e isso só é honesto se o core for idêntico em todas as plataformas.** Daí a regra de nada de `#if` de sistema operacional dentro do `core/`.
- O Java legado do Android não precisa chegar a 90% de uma vez. Código novo ou alterado segue a regra, e a cobertura total funciona como catraca: nunca cai.

## Como os 14 ADRs foram escritos

Aqui entra o workflow. Escrever 14 documentos sérios é o tipo de tarefa que mostra se ele funciona ou não.

1. **Um brief comum**, com as decisões finais, lido por todos.
2. **5 escritores em paralelo**: 2 Opus e 3 Sonnet, cada um levou de 2 a 7 minutos.
3. **Conferência de consistência** por um Opus, cruzando os 14.
4. **Revisão independente do Fable**, recebendo os documentos sem as conclusões de quem escreveu. Dois ADRs (0008 e 0012) voltaram como "rework", e ele apontou **8 achados graves**.
5. **Segunda rodada**: 2 Opus corrigiram todos.
6. **Triagem das perguntas abertas**: 4 bloqueantes, respondidas por mim; 10 que se resolvem com spike; 10 para etapas futuras.

Os achados graves, em português claro:

- Um check obrigatório que **travaria o PR de atualização automática**, porque esse PR seria aberto por um token que não dispara workflows.
- Uma **pinagem de certificado TLS que o OpenSSL ignoraria** na configuração proposta. Ou seja, a proteção estaria escrita, mas não funcionaria.
- A **identidade do app cifrada pelo Keystore do Android, restaurada de um backup** num aparelho novo: impossível de decifrar. A solução foi tirar do backup e oferecer "resetar identidade e parear de novo".
- Uma **catraca de cobertura do Java que falharia** justamente quando classes testadas migrassem para o core.
- **Janela de vídeo com interface por cima que não funciona no Wayland**, do jeito que estava descrito.
- Diferenças no build do moonlight-common-c, deriva entre o Gradle e os presets do CMake e o lugar certo dos testes de fuzzing.

Nenhum desses é erro de digitação. São coisas que só apareceriam meses depois, no meio da implementação, ou pior, em produção. Por isso a revisão independente existe.

As 4 perguntas bloqueantes e o que eu respondi:

- O estável é compilado do **mesmo commit do RC** que foi testado.
- Falha no CI do `develop` **bloqueia** a promoção para estável.
- O CI de PR tem um orçamento: **p90 de até 8 minutos**.
- **minSdk 24** no Android, e só 64 bits.

No mesmo dia, os 14 ADRs foram revisados por mim, corrigidos e **aceitos**: [PR #108](https://github.com/eumarcodev/Selene-Game-Streaming/pull/108), que trouxe os ADRs, e [PR #110](https://github.com/eumarcodev/Selene-Game-Streaming/pull/110), que mudou o status de todos para *Accepted*. A issue épica é a [Helios-Server #219](https://github.com/eumarcodev/Helios-Server/issues/219).

## Os números

| Item | Valor |
|---|---|
| Spike: início da sessão no Windows | 2,6 s |
| CI de PR do Selene hoje (medido) | 3,0 a 4,1 min |
| CI de PR do Helios hoje (medido) | 7,5 a 11,7 min |
| CI de PR projetado para o core, com cache | 3,5 a 6,5 min |
| Meta aprovada para o CI de PR | p90 ≤ 8 min |
| ADRs escritos, revisados e aceitos | 14, no mesmo dia |
| Achados graves da revisão do Fable | 8, todos corrigidos |
| Estimativa do épico | 7 a 11 meses de trabalho focado |

O tempo do CI tem história: no Helios, o CI de PR chegou a quase 12 minutos e acabou desligado. Por isso o orçamento agora está num ADR, com número.

## Onze meses? Aposto que não

A estimativa dos agentes foi de 7 a 11 meses: a fatia vertical no Windows (parear e abrir uma sessão HEVC) de 8 a 12 semanas, a migração da lógica do Android de 8 a 12, um host falso para testes de 4 a 7.

Eu acho que não vai tudo isso, nem perto. O Claude vai cantar. E esse é o ponto: este projeto vai ser um teste prático do meu workflow. Com as regras escritas, os ADRs aceitos e os portões automáticos no CI, vamos ver se ele é objetivo de verdade, ou se a estimativa estava certa.

## E o Ally X?

Eu não tenho um ROG Ally X. Então o README vai dizer isso com todas as letras: o hardware de aceite é o meu PC (Ryzen 7 5700X, RX 9070 XT, Helios na mesma máquina) e, quando chegar, um notebook Windows. O Ally X vai rodar o build de Windows, mas sem eu ter testado nele. O Linux também vai sair, com o aviso de que não foi testado em hardware, até o notebook virar dual boot. iOS fica para depois, porque a licença do app (GPL-3, herdada do Moonlight e do Artemis) precisa ser resolvida antes. O Switch desbloqueado, que alguns usuários já pediram, também fica para depois.

E nada de telemetria até eu analisar a LGPD. Se algo der errado, a ideia é um relatório local que o próprio usuário anexa numa issue.

## O que vem agora

No fim, o "port para Windows" virou uma arquitetura nova. O Selene vai se tornar um repositório multiplataforma, pensado e estruturado, com objetivos claros e regras de desenvolvimento escritas.

A ordem:

1. Um PR que **só move arquivos** (o Gradle vai para `apps/android`), sem mudar comportamento, validado instalando o RC como atualização.
2. O corte para 64 bits e minSdk 24.
3. O core: a fatia vertical no desktop, parear e abrir uma sessão HEVC.
4. PyroWave no desktop, os recursos do Helios e, por último, a migração da lógica do Android.

O experimento de pentest que eu prometi no [post anterior](/posts/ai-workflow-repo/#o-próximo-experimento) vai ter que esperar. O GTA VI também. Talvez eu zere um dia, mas isso aqui é mais importante.
