---
title: "Por que existe uma garagem de baixa latência"
description: "Quinze anos caçando milissegundos em sistemas sérios, agora aplicados a um problema bem caseiro: jogar no quarto sem aceitar 30 fps."
pubDate: 2026-12-05
order: 1
tags: ["garage", "latency", "streaming", "amd"]
draft: false
---

Toda garagem tem uma bancada com um projeto pela metade, uma caixa de ferramentas que não fecha direito e alguém que diz "só mais um ajuste" às duas da manhã. A minha garagem é feita de código, e o projeto pela metade sempre tem a ver com milissegundos.

Este blog é onde eu vou abrir essa bancada.

## De onde eu venho

Programo há uns 15 anos. Boa parte desse tempo foi em sistemas onde latência não é detalhe: programação de alta performance, sistemas distribuídos de alto volume e baixa latência. Também trabalhei em sistemas de alto risco, construindo computadores de bordo para locomotivas, onde um atraso não é um incômodo, é um problema de segurança. E passei por projetos de visão computacional para engenharia viária e monitoramento de trânsito, onde cada quadro de vídeo tem que ser processado a tempo.

Hoje meu dia a dia é .NET, nuvem (Azure), pipelines, Kubernetes e segurança. E, como todo mundo, estou aprendendo a usar IA de verdade no trabalho e nos projetos pessoais, não só para gerar texto bonito. Isso também vai aparecer por aqui.

## O problema caseiro

Minha máquina principal fica no meu canto de trabalho. Eu queria sair dali e jogar no quarto, com a minha esposa por perto, na TV, no celular ou num tablet de entrada. Com qualidade aceitável e, principalmente, **mensurável**. "Parece bom" não serve: se não dá para medir, não dá para melhorar.

Aí chegou o GTA VI. A 30 fps. E eu me recuso a jogar a 30 fps.

Foi assim que começou a caçada. O plano: tirar a imagem do PS5 por uma placa de captura barata, que o público brasileiro consiga comprar, deixar o PC fazer o trabalho pesado (geração de quadros e upscaling) e mandar o resultado por streaming para a TV, o celular ou o tablet. A meta: pelo menos 4K60. O inimigo: cada milissegundo de input lag e de latência que esse caminho todo adiciona.

## Por que "Low Latency Garage"

**Low latency** porque o objetivo é sempre tirar o máximo do hardware que já está na mesa, sem precisar comprar outro.

**Garage** porque é feito em casa: fim de semana, noites em claro, mexendo linha por linha atrás de mais um pouco de performance. Eu sou assim fora do computador também. Mexo nas minhas motos e no meu carro, toco a reforma da minha casa e me arrisco na marcenaria. Gosto de fazer as coisas com as próprias mãos, e código não é diferente.

## Por que AMD

Quase todo conteúdo sobre streaming de jogos, captura e codificação de vídeo assume que você tem uma placa NVIDIA. Faz sentido, é a maior do mercado. Mas muita gente aqui no Brasil tem AMD, e eu também: uma Radeon RX 9070 XT. Quero trazer conteúdo acessível para quem está desse lado. Um exemplo: o Remote Play do PS5 travava na minha placa, a causa era um vazamento no pool do D3D12VA, e a correção acabou entrando no projeto original.

## A bancada

Tudo o que aparecer aqui foi testado neste equipamento:

- **PC:** Ryzen 7 5700X, Radeon RX 9070 XT, 32 GB de RAM DDR4 a 3600 MT/s, placa-mãe B550M AORUS ELITE
- **Celular principal:** Poco X8 Pro Max
- **Tablet de teste:** Redmi Pad 2, propositalmente de entrada
- **Console:** PS5 fat, ainda com leitor de disco
- **Captura:** uma placa de captura HDMI USB barata (o modelo e os números dela estão [neste post](/posts/latency-hunt-lowlat-capture/))

## O que vem por aí

O primeiro relato técnico é a história do meu primeiro PR open source, [o frame 71 no Veyra](/posts/veyra-frame-71/). Depois vem [a caçada à baixa latência](/posts/latency-hunt-lowlat-capture/): como foi construída, como foi testada e como foi comprovada. Spoiler: o caminho da entrada HDMI até o fóton na tela saiu de 62 ms para 25 ms.

No caminho vão aparecer os projetos que nasceram dessa caçada:

- **lowlat-capture:** medir o atraso da placa de captura, ajustar o firmware e escrever um visualizador próprio
- **Helios:** host de streaming de jogos para Windows, da linhagem Sunshine e Apollo
- **Selene:** cliente Android de streaming, da linhagem Moonlight e Artemis, testado em aparelhos reais
- **pyrowave** e **moonlight-common-c:** o que fica por baixo do capô, o codec de vídeo e o protocolo
- contribuições no **PushFPS** e no **Veyra-NRVideo**

## As regras da garagem

1. Número sem medição não entra.
2. Técnico primeiro, piada depois (mas a piada entra).
3. Português primeiro, com versão em inglês, porque a internet é grande.

Pega um café. A bancada está aberta.
