---
title: "Cinco PRs no PushFPS: de um fork de madrugada à v4.6.0"
description: "Prometi no post dos 62 → 46 → 25 ms que o PushFPS ia ganhar um post só dele. Um fork, uma madrugada, medições com o lowlat-capture e cinco PRs mesclados no projeto original: minha segunda contribuição open source."
pubDate: 2026-12-05
order: 5
tags: ["pushfps", "lowlat-capture", "latency", "frame-generation", "fsr", "open-source", "amd", "ps5"]
draft: false
---

No [post dos 62 → 46 → 25 ms](/posts/latency-hunt-lowlat-capture/) eu prometi que o PushFPS ia ganhar um post só dele. Aqui está.

## O que é o PushFPS

O [PushFPS](https://github.com/DosukaSOL/PushFPS), do DosukaSOL, pega um jogo de console a 30 fps vindo de uma placa de captura e entrega 60 ou 120 fps no PC, com geração de quadros por IA. Roda no Windows, em placas NVIDIA e AMD, é GPL-3.0 e é construído sobre o [Veyra](https://github.com/Likely7/Veyra-NRVideo), o mesmo projeto do [frame 71](/posts/veyra-frame-71/). Tem a geração de quadros própria (PushFlow) e a da AMD (FSR).

Conheci pelo vídeo [Grand Theft Auto 6 "60 FPS & Beyond" | Veyra / PushFPS In-Depth Guide](https://www.youtube.com/watch?v=cpDO5c8agp0), do canal BenchmarKing. É exatamente o meu caso: PS5 com GTA VI a 30 fps e um PC com uma RX 9070 XT para fazer o resto. Só que a placa de captura não é a mesma.

## A placa do vídeo e a minha

Pela descrição do vídeo, o BenchmarKing usa uma **Elgato 4K60 Pro MK.2**, placa interna PCIe, com um PC dedicado só para gravar. Eu nem achei essa placa à venda de verdade no Brasil. E as placas topo de linha da Elgato estão absurdamente fora de cogitação para quem só quer *jogar* no PC. Os preços que encontrei hoje, 5 de dezembro de 2026:

| Placa | Tipo | Preço no Brasil |
| --- | --- | --- |
| Elgato 4K60 Pro MK.2 (a do vídeo) | interna, PCIe, 4K60 HDR | R$ 3.900 num anúncio na Amazon Brasil (R$ 3.705 no Pix) |
| Elgato 4K X | externa, USB, até 4K144 | R$ 2.479,99 na KaBuM, esgotada |
| Elgato 4K Pro | interna, PCIe, HDMI 2.1 | R$ 1.799,99 na KaBuM, esgotada |
| MS2131 da 8x Tech (a minha) | externa, USB 3.0 | **R$ 85,40**, no Pix |

Lá fora, a 4K60 Pro MK.2 sai por uns US$ 230 a 250 na Amazon americana. A placa dele faz sentido para quem grava vídeo para um canal; para jogar, a placa de R$ 85 com o [firmware modificado](/posts/latency-hunt-lowlat-capture/) dá conta.

## O fork

A placa de captura chegou em 27 de novembro. No dia 28 saíram os 46 ms e os 25 ms do post anterior, e naquela mesma noite eu fiz o fork, o [eumarcodev/PushFPS](https://github.com/eumarcodev/PushFPS). Com o lowlat-capture já medindo a placa, o próximo pedaço do caminho a ser medido era o próprio PushFPS.

A regra que eu segui desde o começo: o código fica no fork, as medições ficam no [lowlat-capture](https://github.com/eumarcodev/lowlat-capture), em `docs/evidence/`. E cada mudança vai para o projeto original como pull request, sempre com os números junto. Todos os PRs linkam os arquivos de evidência.

A bancada: RX 9070 XT, uma Samsung QN90F 4K a 165 Hz (Game Mode, VRR ligado), a placa MS2131 com o firmware modificado e o PresentMon medindo do Present até a tela.

## A madrugada de 28 para 29

O primeiro PR, o [#41](https://github.com/DosukaSOL/PushFPS/pull/41), saiu às 23h do dia 28 e nem é sobre latência: compilar o PushFPS sem o Remote Play quebrava com um erro C2039 no `PushDiscord.cpp`. O CI sempre compila com o Remote Play ligado, então nunca via a falha. Doze linhas mudadas.

Às 2 e pouco da manhã saíram os outros três:

- **[#43](https://github.com/DosukaSOL/PushFPS/pull/43), Lowest latency com tearing.** Com a geração de quadros desligada, o modo "Lowest latency" passa a mostrar cada quadro assim que ele chega, sem esperar a próxima atualização da tela. A 165 Hz fixos, do Present até a tela caiu de **3,97/6,50 ms** (p50/p95) para **0,77/0,90 ms**. Com VRR e a taxa de atualização dinâmica do Windows ligada, o desktop ficava a 60 Hz e o mesmo trecho dava de **23,7 a 33 ms**; com o PR, menos de 1 ms. Com a geração de quadros ligada, nada muda: continua com vsync e VRR.
- **[#44](https://github.com/DosukaSOL/PushFPS/pull/44), um relógio de medição.** Um relógio de milissegundos desenhado dentro do próprio quadro do PushFPS, desligado por padrão. Serve para quem mede com a câmera do celular, como eu fiz no post anterior, sem precisar de uma segunda janela por cima da imagem.
- **[#45](https://github.com/DosukaSOL/PushFPS/pull/45), o aviso da janela.** Em janela, o Windows sempre compõe a imagem: uns **12 ms** do Present até a tela, contra **0,81 a 0,87 ms** em tela cheia. São até duas atualizações da tela a 165 Hz. O PR só muda o texto de ajuda, para o usuário saber o que está pagando. O teste de 62 ms do post anterior foi feito com o PushFPS numa janela, então parte daquele número era essa composição.

Às 4h saiu a v4.5.9.1 do fork, com essas três mudanças, para eu jogar com elas.

## Domingo, 29: o alvo de 60 e o engasgo

No dia seguinte vieram mais duas versões do fork.

A **v4.5.9.2** atacou o alvo de 60 fps, que parecia mais lento que o de 120. Eram duas causas. A primeira era a própria medição: o p95 por segundo guardava uns 40 s de histórico, e os pares lentos do começo ficavam lá dentro, mostrando 33,7 a 42,6 ms quando o real era 25,3 a 31,1 ms. A segunda era real: um limite de 60 igual à saída do 2X segurava cada quadro até 16,7 ms para alinhar a uma grade. No gerador de teste, o p50 com alvo 60 foi de 24,9–30,6 ms para 24,4–24,6 ms. No PS5 com GTA VI, alvo 60 e alvo 120 ficaram iguais. A mesma versão trouxe um preset do GTA VI que configura tudo num clique.

A **v4.5.9.3** corrigiu o engasgo. Quando o jogo segura uma imagem por três atualizações e depois por uma, dois quadros reais chegam a 50 ms um do outro em vez de 33. O PushFPS aprendia a fase dos pares com essa leitura, ela subia uns 8,3 ms, e duas dessas num segundo levantavam a fase de 25,5 para uns 34 ms pelo segundo inteiro. Com a correção, no PS5, os quadros lentos caíram de **217, 534 e 325** para **0, 1 e 0** nas três rodadas. Depois joguei 45 minutos de GTA VI: a fase passou de 30 ms em 3% dos segundos (eram 9% na 4.5.9), com 1.098 engasgos do jogo no caminho, e do Present até a tela ficou em 0,47/0,84 ms. Essa correção virou o [#46](https://github.com/DosukaSOL/PushFPS/pull/46), montado do zero sobre o código do projeto original, sem nada do fork no meio.

## 5 de dezembro, 5h41 da manhã

Os cinco PRs ficaram abertos uma semana. Hoje, 5 de dezembro, às 5h41 da manhã, o DosukaSOL mesclou os cinco de uma vez, sem nenhum comentário. Às 6h35 saiu a [v4.6.0](https://github.com/DosukaSOL/PushFPS/releases/tag/v4.6.0), e as notas da versão explicam as mudanças em linguagem de usuário e terminam com um agradecimento: "Thanks to eumarcodev for the Lowest latency work, the measurement clock and the hitch fix".

Fiquei muito contente. O que eu corrigi para mim agora vai chegar a mais e mais gente usando o PushFPS. É esse o espírito do open source. É minha segunda contribuição, depois do [frame 71 no Veyra](/posts/veyra-frame-71/).

## O que fica no fork

Nem tudo subiu. O preset do GTA VI, por enquanto, é uma coisa pessoal minha, então fica no fork. A atualização automática do fork também, porque ela aponta para as minhas próprias versões. A correção do alvo de 60 não foi oferecida ao projeto original; não há registro do motivo.

O projeto original já está na 4.7.0, e o meu fork ficou 48 commits para trás. O próximo passo é atualizar o fork.

## E o GTA VI?

No dia a dia eu jogo com FSR e geração de quadros pelo PushFPS. Com o PS5 rodando GTA VI (geração de quadros FSR 4 2X, upscaling FSR 4.1 até 4K), o log mostra **25,7 ms** da captura até o Present, com alvo de 120 e "Lowest latency" ligado.

Falta uma coisa, e deixo isso claro: o teste de ponta a ponta com o celular, da entrada HDMI até a tela, **com geração de quadros**, ainda não foi feito. O último número de celular com o PushFPS, os 46 ms, é de antes de todas essas correções. Somando a placa (~21 ms) e os 25,7 ms, a conta dá perto de 47 ms, mas é conta, não medição.

Tenho uma ideia para o próximo passo: integrar o lowlat-view, o visualizador que deu 25 ms de ponta a ponta, dentro do PushFPS, e ver como ele se comporta com upscaling e geração de quadros. Ainda é só uma ideia.

## Transparência: a IA

Assim como no lowlat-capture, boa parte do código e das medições foi feita com o Claude Code, e cada PR diz isso no rodapé ("Generated with Claude Code"). As decisões, o que subir e o que deixar no fork, os testes no PS5 e os 45 minutos de GTA VI ficaram comigo. Os números brutos, inclusive o que deu errado, estão no [lowlat-capture](https://github.com/eumarcodev/lowlat-capture), em `docs/evidence/`. Como esse trabalho com a IA funciona, com regras, subagentes e memória, está no post [meu workflow com IA, v1](/posts/ai-workflow-v1/).
