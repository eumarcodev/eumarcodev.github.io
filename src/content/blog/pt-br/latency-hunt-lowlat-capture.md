---
title: "62 → 46 → 25 ms: a caçada à latência numa placa de captura de R$ 85"
description: "Prometi no primeiro post dizer qual é a placa de captura e como o caminho da entrada HDMI até o fóton na tela caiu de 62 para 25 ms. Aqui está: medição com o celular, firmware modificado e um visualizador próprio, em dois dias."
pubDate: 2026-12-05
order: 4
tags: ["lowlat-capture", "latency", "capture-card", "firmware", "pushfps", "ps5", "amd"]
draft: false
---

No [primeiro post](/posts/why-low-latency-garage/) eu deixei duas promessas: dizer qual é a placa de captura e contar como o caminho da entrada HDMI até o fóton na tela saiu de 62 ms para 25 ms. Este post paga as duas.

## A placa

É esta: **Placa de Captura 4K USB 3.0 HD 60 fps Full HD 1080p, 8x Tech, preta**, comprada no Mercado Livre em 24 de novembro. O preço de tabela era R$ 199,90; com desconto e cupom, paguei **R$ 85,40 no Pix**. Chegou em 27 de novembro.

Por dentro, ela usa um chip da família **MacroSilicon MS2131**: o Windows a enxerga como "USB3 Video" (`USB\VID_345F&PID_2131`) e usa o driver de vídeo que já vem no sistema. O "4K" do anúncio é da entrada: ela aceita um sinal 4K, mas entrega no máximo **1080p a 60 fps** (1440p só a 30). Para o meu caso, 1080p60 é exatamente o que importa.

Não tenho relação nenhuma com o vendedor e não ganho nada indicando a placa. Escolhi uma placa barata de propósito: a ideia do blog é um caminho que o público brasileiro consiga montar.

## Sentir não é medir

Eu senti o atraso. A pergunta era se aquilo era real ou se era impressão minha. A desconfiança de engenheiro de software falou mais alto: antes de mexer em qualquer coisa, eu precisava de um número.

Daí nasceu o [lowlat-capture](https://github.com/eumarcodev/lowlat-capture), no mesmo dia em que a placa chegou. A medição tem duas partes:

- **Só a placa (loopback):** a ferramenta `lowlat-probe` desenha um relógio em milissegundos, com um selo CRC-16, numa saída de vídeo do PC. Essa saída entra na placa, e o próprio programa lê o relógio de volta nos quadros capturados. A diferença é o atraso da placa, do USB e do driver. Cada rodada dura pelo menos 3 minutos, porque rodadas de 30 segundos variavam até 9 ms entre si.
- **Da entrada HDMI até o fóton:** um relógio nativo no monitor e, ao lado dele, o relógio que passou pela placa. O celular (POCO X8 Pro Max) filma os dois em câmera lenta a 240 fps, e um script (`read_clocks.py`) lê os dígitos quadro a quadro, quase 15 mil quadros por teste. Como os dois relógios estão no mesmo monitor, o atraso do monitor se cancela.

Sem fotodiodo e sem LED: um celular e um script. O modo de 960 fps do celular ficou de fora, porque ele é interpolado e borra os dígitos.

## 62 ms: o ponto de partida

O primeiro teste com o celular, em 27 de novembro, deu **62 ms** de mediana (p5 49, p95 76), com a placa original e o PushFPS 4.5.8 numa janela. Dividindo: uns **41 ms** eram da placa, do USB e do driver; uns **21 ms**, do lado do PC (PushFPS, composição do Windows e a espera pela próxima atualização do monitor de 165 Hz). Em tela cheia deu 66 ms; com geração de quadros 2x, 72 ms.

Então veio a parte frustrante: **nenhum ajuste de software mudou nada**. Media Foundation ou DirectShow, YUY2 ou MJPEG, entrada 1080p ou 4K: tudo ficava entre 40 e 42 ms, com ruído de uns 2,6 ms. O motivo apareceu nas medições: o relógio de saída da placa não está travado no sinal HDMI que entra. A latência fica num patamar e, de tempos em tempos, a placa "escorrega" um quadro inteiro. Não havia configuração no Windows que resolvesse isso. O problema estava dentro da placa.

## Abrindo a placa: escovando bits

O MS2131 roda um microcontrolador 8051. A análise do firmware no Ghidra (943 funções) mostrou que não existe genlock por hardware, só um ajuste grosso dentro de uma interrupção de timer.

O detalhe que mais me marcou: **o firmware da minha placa era uma build diferente** (de 9 de abril de 2025) da que a pesquisa pública sobre esses chips usou. Os patches que já existiam não serviam. Foi preciso refazer o caminho, e foi bom relembrar como é divertido escovar bits num protocolo USB.

Outra surpresa: consultar a placa por HID durante a captura atrapalha a própria captura. Umas 25 leituras por segundo deixavam a saída em 63,4 fps, com cerca de 250 escorregões por minuto; até 7 leituras por segundo já destravavam o genlock.

Na primeira gravação de firmware, deu medo. Depois eu entendi que havia um propósito maior, e que o pior caso não era tão ruim: se a placa morresse, era uma compra no Mercado Livre, e um gravador resolveria o problema. Não precisou.

Os degraus, medidos só na placa (loopback):

| Firmware | O que muda | Média | p95 | Escorregões/min |
|---|---|---|---|---|
| Original | — | 41,60 ms | 49,34 ms | 6,3 |
| FW4.3 | genlock ajustado via HID | 35,98 ms | — | — |
| FW4.4 | genlock ligado por padrão (2 h de teste) | 36,45 ms | 40,90 ms | — |
| **FW4.5c** | **genlock + buffer único** | **21,08 ms** | **22,20 ms** | **0,8** |

O FW4.5c corta **49%** do atraso médio da placa, **55%** do p95 e **87%** dos escorregões, num teste contínuo de 20 minutos. A maior parte do ganho veio do buffer único (de 36,45 para 21,08 ms). Pelo nome, a placa deixa de segurar um quadro a mais antes de mandá-lo ao PC.

Não foi em linha reta. A primeira versão do buffer único passou em 52 testes no simulador e, na placa de verdade, ligava e desligava a cada poucos segundos: o simulador não reproduzia o quadro atrasado que a placa entrega de vez em quando. A FW4.5b ainda alternava umas 1,7 vezes por minuto. A FW4.5c parou de deixar que leituras de fase encerrassem o buffer único, e segurou. Simulador verde não é hardware verde.

## 46 ms: o firmware no teste do celular

Com o FW4.5c gravado, o mesmo teste do celular, em 28 de novembro, deu **46 ms** de mediana (p5 35, p95 57): 16 ms a menos (−26%). A parte da placa agora era de uns 21 ms. O resto, uns 25 ms, era o lado do PC.

## 25 ms: um visualizador próprio

Se a placa já estava no limite, faltava o PC. Escrevi um visualizador mínimo, o **lowlat-view**: captura pelo Media Foundation em YUY2 1080p60, converte num shader D3D11 e apresenta numa swap chain flip-model com tearing liberado, na própria thread de captura, sem fila. Do quadro chegar até o Present são 0,37 ms, e o Windows entrega direto à tela (independent flip, sem passar pela composição).

Resultado do celular, ainda em 28 de novembro: **25 ms** de mediana (p5 21, p95 35), em 14.775 quadros lidos. O lado do PC caiu de uns 25 ms para uns 3 ms. A auto-medição do visualizador ficou a meio milissegundo do celular. O p95 de 35 ms vem dos momentos em que a placa ainda escorrega um quadro por 2 a 4 segundos.

A placa chegou em 27 de novembro. Os 46 ms e os 25 ms saíram no dia seguinte.

## E o GTA VI?

Os 25 ms são do visualizador puro, **sem geração de quadros**. No dia a dia eu jogo com FSR e geração de quadros, pelo PushFPS. Com o PS5 rodando GTA VI (geração de quadros FSR 4 2X, upscaling FSR 4.1 até 4K), o log do PushFPS mostra **25,7 ms** da captura até o Present, com alvo de 120 e "Lowest latency" ligado. Esse número não inclui a placa; o teste do celular de ponta a ponta com geração de quadros ainda vai ser refeito. Somando a placa (~21 ms) e esse trecho, a conta dá algo perto de 47 ms da entrada HDMI até a tela.

O PushFPS ganhou [um post só dele](/posts/pushfps-five-prs/). Em resumo: fiz um fork, medi tudo com o lowlat-capture e mandei cinco PRs para o projeto original. Os cinco foram mesclados hoje, 5 de dezembro, e já estão na versão 4.6.0. É minha segunda contribuição para a comunidade open source, depois do [frame 71 no Veyra](/posts/veyra-frame-71/), e estou muito feliz com ela.

## Transparência total: a IA

Boa parte do código e da análise deste projeto foi escrita por IA, e o [README](https://github.com/eumarcodev/lowlat-capture#how-this-project-is-run-engineering-principles-and-ai) diz isso com todas as letras. O agente principal foi o Claude Opus 5.5, no Claude Code: pesquisa, análise do firmware, código, testes no simulador, rodadas no hardware e documentação. O Claude Fable 5.2 fez revisões independentes, só de leitura, das imagens de firmware antes das gravações. Ficou comigo cada decisão, a aprovação de cada gravação na flash, plugar e replugar a placa, a conferência visual da imagem e o hardware.

Os erros da IA estão listados no README, junto com o jeito como foram pegos. Três deles:

- O mock dos testes do gravador zerava um contador de páginas que o firmware real não zera. O mock escondia um bug que deslocaria todas as gravações seguintes. Foi achado ao reforçar o gravador e corrigido no PR #2.
- Testes sem supervisão rodaram com as configurações erradas, e a IA primeiro culpou o bloqueio de tela. A causa real era o bloqueio de primeiro plano do Windows, que jogava toda rodada depois da primeira numa janela sem borda a 60 Hz.
- A primeira versão do buffer único, verde no simulador e instável na placa, que contei acima.

Foi ali que começou a nascer o meu jeito de trabalhar com IA: medir antes de afirmar, mais de um instrumento, portas de verificação antes de gravar na flash, erros às claras. Virou post: [meu workflow com IA, v1](/posts/ai-workflow-v1/).

## E agora?

Ainda estou testando. Por enquanto jogo só no meu PC, e preciso jogar mais (sim, é trabalho duro) para ter certeza de que está estável antes de prometer qualquer coisa além disso.

Um aviso, se você tiver a mesma placa: o firmware modificado foi testado em **uma única** placa, com aquele firmware de 9 de abril de 2025. Gravar firmware pode inutilizar a placa. Está tudo no [repositório](https://github.com/eumarcodev/lowlat-capture), com as medições brutas em `docs/evidence/`, inclusive as tentativas que falharam.
