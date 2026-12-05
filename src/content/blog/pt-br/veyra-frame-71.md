---
title: "O frame 71: como um bug na minha AMD virou meu primeiro PR open source"
description: "O Remote Play do PS5 no Veyra morria sempre no frame 71 da minha RX 9070 XT. A caçada passou pelo FFmpeg, por um teste que não valia e terminou no meu primeiro PR mesclado."
pubDate: 2026-12-05
order: 2
tags: ["veyra-nrvideo", "open-source", "ffmpeg", "d3d12va", "amd", "ps5"]
draft: false
---

Quinze anos programando e nenhum pull request open source. Não por falta de vontade: sempre faltava o problema certo, aquele que incomoda o suficiente para você abrir o código dos outros e ir até o fim.

Em novembro de 2026 esse problema apareceu, e ele tinha número: **71**.

## Como cheguei no Veyra

O plano do [primeiro post](/posts/why-low-latency-garage/) era jogar GTA VI sem aceitar 30 fps: tirar a imagem do PS5, deixar o PC fazer o trabalho pesado e jogar onde eu quisesse. Foi aí que eu vi o vídeo do Rodrigo Baltar, [COMO JOGAR GTA 6 em 60 FPS INSANOS!!!](https://www.youtube.com/watch?v=SrA9XdAZhlY), mostrando o **Veyra NR** ([Veyra-NRVideo](https://github.com/Likely7/Veyra-NRVideo)). Ele é um player para Windows que aplica super resolução, melhoria de imagem e geração de quadros em vídeos, imagens e placas de captura, e ainda faz Remote Play do PS5.

Era exatamente o que eu queria. Instalei, liguei o Remote Play com decodificação por hardware na minha RX 9070 XT e... caiu.

## O sintoma

Caía sempre no mesmo lugar. O log dizia:

```text
videoCallbacks=71
avcodec_send_packet failed code=-22
...
quitReason=4 error=2004
recovery stopped attempts=3
```

Setenta e um quadros de vídeo e acabou. O app tentava reconectar três vezes, todas falhavam com o erro 2004, e ele desistia.

Para quem depura, "sempre no mesmo lugar" é a melhor notícia possível. Bug determinístico é bug que dá para pegar.

## Seguindo o rastro

O `-22` é o `EINVAL` do FFmpeg, a biblioteca que o Veyra usa para decodificar o vídeo. Ou seja, o decodificador estava recusando pacotes. A pista seguinte estava no que a GPU informava ao abrir o decodificador D3D12 (D3D12VA): `configFlags=0x4`, tanto em H.264 quanto em HEVC.

Esse `0x4` é a flag `REFERENCE_ONLY_ALLOCATIONS_REQUIRED`. Algumas GPUs, como a minha, exigem que os quadros de referência do decodificador (os quadros anteriores que o codec usa para montar os próximos) fiquem em alocações separadas, só para referência. O FFmpeg mantém um pool dessas alocações.

E o pool vazava. No FFmpeg 9.0.1, em `libavcodec/d3d12va_decode.c`, havia dois problemas:

- quando uma superfície de saída reciclada ainda estava na lista de referências (`ref_resources[]`), ela ganhava um slot novo em vez de reaproveitar o próprio;
- a busca por slot livre ignorava o slot extra que o código aloca (são `max_num_ref + 1` slots, e só `max_num_ref` eram verificados).

A cada quadro sobrava um slot preso, até chegar a mensagem `No space for new Reference frame!`. A partir daí, todo pacote voltava `EINVAL`.

E por que nem todo mundo via isso? Por dois motivos. GPUs que não exigem esse modo nunca alocam esse pool. E o Veyra decodifica com uma thread só e uma fila pequena, segurando poucos quadros, que é justamente a condição que faz o vazamento aparecer.

## Reproduzir antes de corrigir

Antes de mexer em qualquer coisa, eu queria reproduzir o bug fora do Veyra, sem PS5, de forma que qualquer pessoa pudesse repetir. Gerei um clipe H.264 1080p60 e rodei:

```text
ffmpeg -threads 1 -hwaccel d3d12va -i clip.mp4 -frames:v 600 -f null -
```

O detalhe que custou tempo foi o `-threads 1`. Com o padrão do FFmpeg (threads automáticas), o bug **não aparece**, porque o threading de quadros segura quadros suficientes para esconder o vazamento. Só ao imitar o jeito do Veyra ele surgiu:

| Build | Quadros decodificados | Erros `No space` / `EINVAL` |
|---|---|---|
| FFmpeg 9.0.1 original | 17 de 600 | 3583 |
| Com a correção | 600 de 600 | 0 |

## A correção já existia

Com a causa na mão, fui olhar o FFmpeg upstream, e alguém já tinha corrigido. Em junho de 2026, Kacper Michajłow mandou para o FFmpeg o commit [`bcd2c69e087a`](https://github.com/FFmpeg/FFmpeg/commit/bcd2c69e087a09b07cf45c6bd2428ee1ccb2925c), "fix reference-only resource pool exhaustion". O Veyra só estava numa versão anterior, sem ele.

Então o trabalho mudou de "escrever a correção" para "trazer a correção certa, provar que ela resolve e deixar isso fácil de manter":

- **backport sem mudar uma linha:** o arquivo de partida no 9.0.1 era idêntico ao do upstream antes da correção, então o patch entrou literalmente como estava, documentado ao lado dos outros patches de FFmpeg do projeto;
- **compilar o FFmpeg do zero no Windows**, com MSVC, MSYS2, nasm e os patches do vcpkg, para ter DLLs com e sem a correção e comparar.

Lição número um da garagem open source: **antes de escrever uma correção, procure no upstream.** Às vezes o trabalho que falta não é o código, é a ponte.

## O teste que não valia

Com as DLLs corrigidas numa cópia separada do Veyra, fui testar no PS5. E... falhou do mesmo jeito.

Não era a correção. O atalho do menu Iniciar abria a versão **instalada** do Veyra, não a minha cópia de teste. Eu estava medindo o programa errado. Desde então, confiro na lista de módulos do processo de onde está vindo o `avcodec-63.dll` antes de acreditar em qualquer número.

Com o executável certo, o resultado foi este:

- **1080p60 HEVC:** 5555 quadros decodificados por hardware (D3D12VA, sem fallback para software);
- **1080p30 HEVC:** 19261 quadros;
- **nenhum** `-22` e **nenhum** `2004`. A versão original falhava no quadro 71 todas as vezes.

## O que mais entrou no PR

Três commits, cada um com uma preocupação:

1. **O backport da correção do FFmpeg**, como descrito acima.
2. **Avisos do FFmpeg no log do app** durante o Remote Play, como linhas `[ffmpeg]`, com limite de 1 KiB por linha, no máximo 20 linhas por segundo e repetições agrupadas. O próximo bug desse tipo vai aparecer no log com nome e sobrenome, em vez de virar um `-22` mudo.
3. **Reconexão mais paciente.** A espera genérica de 1, 2 e 4 segundos tentava reconectar enquanto o PS5 ainda estava liberando a sessão anterior. Depois da queda de uma sessão ao vivo, o app agora espera 20 segundos. Os outros casos mantêm o comportamento antigo, e a espera continua cancelável.

O PR também diz com todas as letras o que **não** foi verificado: os commits 2 e 3 só passaram por checagem de sintaxe no MSVC, e as DLLs de teste foram compiladas sem dav1d e zlib, então não servem como release. Dizer o que você não testou faz parte do teste.

## E a IA nisso tudo

Usei IA, o Claude Code, em todo o caminho: para ler logs, navegar no código do Veyra e do FFmpeg, montar a toolchain de compilação no Windows, escrever o repro e redigir o PR. Uma revisão independente, feita por outro agente, procurou acesso fora dos limites, vazamento de slot e liberação dupla na correção, e não achou nenhum. Os agentes e skills que usei para os builds locais e para essa correção estão no [meu fork](https://github.com/eumarcodev/Veyra-NRVideo).

A IA encurtou muito a parte braçal. Mas foi medindo que a gente achou o `-threads 1`, e foi desconfiando que a gente achou o atalho errado do menu Iniciar.

## O merge

Abri o [PR #254](https://github.com/Likely7/Veyra-NRVideo/pull/254) às duas da manhã de 22 de novembro, no melhor estilo garagem. Ele foi mesclado em 24 de novembro.

Foi o primeiro PR open source da minha vida, depois de 15 anos de profissão. E foi ali que eu realmente comecei a contribuir com open source. O que veio depois, o lowlat-capture e o PushFPS, nasceu da mesma vontade de ir até o fim. O Helios e o Selene, meus projetos de streaming, já existiam desde 15 de novembro; essa história está [neste post](/posts/helios-selene/).

## Se você tem AMD

Se você usa o Veyra com decodificação por hardware numa GPU AMD e o Remote Play do PS5 cai logo no começo, confira se a sua versão já inclui o PR #254. E se encontrar um bug parecido em qualquer projeto: reproduza, meça, procure no upstream e mande o PR. O pior que pode acontecer é você aprender alguma coisa.
