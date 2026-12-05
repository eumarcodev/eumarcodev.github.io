---
title: "Helios e Selene: o streaming que tirei da garagem (e que foi parar no canal do Viktor)"
description: "O Apollo e o Artemis pararam em 2025. Fiz um fork, coloquei o PyroWave, medi tudo num tablet de entrada e mandei um e-mail para o ViktorKav. Esta é a história completa, até hoje."
pubDate: 2026-12-05
order: 3
tags: ["helios", "selene", "pyrowave", "moonlight-common-c", "streaming", "open-source"]
draft: false
---

Quem joga do PC na TV do quarto provavelmente já passou pelo **Sunshine** e pelo **Moonlight**: o Sunshine roda no PC e manda o jogo, o Moonlight recebe na TV, no celular ou no tablet. Funciona muito bem, desde que o PC fique só para isso.

O problema aparece quando alguém quer continuar usando o computador enquanto outra pessoa joga. Para isso existia uma versão turbinada da dupla, o **Apollo** (servidor) e o **Artemis** (cliente Android), do ClassicOldSong. Eles trouxeram tela virtual, permissões por cliente e sincronização da área de transferência.

Só que o Apollo parou. A última versão estável, a v0.4.6, é de julho de 2025; o último alpha, de agosto de 2025. O Artemis também parou em agosto de 2025. Na comunidade, a dúvida virou tópico no Reddit: [Apollo ou Sunshine em 2026?](https://www.reddit.com/r/MoonlightStreaming/comments/1rdldno/apollo_or_sunshine_in_2026/). Não sei se o autor volta.

Foi aí que eu resolvi continuar de onde ele parou.

## A faísca: dois vídeos do Viktor

Eu acompanho o canal do **ViktorKav** há tempos. Dois vídeos dele sobre streaming de jogos me empurraram para esse projeto: [A Forma PERFEITA de jogar seus jogos de PC na sua TV](https://www.youtube.com/watch?v=iTZa_gKAk9k) e [A Steam Ganhou uma Nova Chance Contra o Moonlight](https://www.youtube.com/watch?v=hQlrgKZQEaM). O segundo mostra o **PyroWave**, um codec wavelet do Themaister que a Steam começou a usar: gasta muito mais banda, mas quando a rede perde um pacote a imagem não congela.

Juntei as duas coisas: pegar o projeto mais avançado, que tinha parado, colocar o PyroWave nele e fazer andar de novo. Começar do Sunshine e do Moonlight seria começar atrás.

## Os nomes

Mantive a linhagem: Sunshine/Moonlight viraram Apollo/Artemis, que agora viram **Helios** (o Sol, servidor para Windows) e **Selene** (a Lua, cliente Android). Na mitologia grega, os dois vêm um passo antes de Apollo e Ártemis.

- [Helios-Server](https://github.com/eumarcodev/Helios-Server)
- [Selene-Game-Streaming](https://github.com/eumarcodev/Selene-Game-Streaming)
- Repositórios de apoio: [moonlight-common-c](https://github.com/eumarcodev/moonlight-common-c) (o protocolo) e [pyrowave](https://github.com/eumarcodev/pyrowave) (o codec)

Os créditos ao ClassicOldSong, à LizardByte (Sunshine) e ao projeto Moonlight estão nos READMEs. Tecnicamente é um fork, e faço questão que isso fique claro.

## Os dois primeiros dias

O repositório nasceu em 15 de novembro de 2026. No mesmo dia saiu o primeiro build estável, o 1.2.0, ainda com o nome Apollo. Em 17 de novembro eu estava no **Helios v1.7.0** e no **Selene v1.4.0**. Todas as versões passaram por um release candidate antes de virar estável. Isso só foi possível porque montei cedo um CI com três canais de atualização (nightly, RC e estável), e o servidor avisa quando sai versão nova.

Em resumo, foram cinco passos.

**1. Uma base saudável.** Consertei o build no Windows (MSYS2, Boost, OpenSSL 4) e um crash do encoder AMF da AMD ao fim da sessão. Troquei o nome do produto e fiz um instalador que migra uma instalação existente do Apollo, com configuração, serviço, firewall e pareamentos. Testei numa atualização de verdade.

**2. PyroWave de ponta a ponta (Helios 1.4.0).** Isso incluiu negociar o formato no protocolo, codificar na GPU a partir da captura D3D11 (via interop com Vulkan) e transportar por RTP. No Android, escrevi um decodificador Vulkan pelo NDK que decodifica até quadro com pacote perdido. No PC, com a RX 9070 XT, codificar e decodificar levam cerca de 0,5 ms cada em 1080p. Com perda simulada, a imagem fica limpa a 5%; a 15% ela fica mole e quadriculada, mas se mexe e nunca congela.

**3. O que só o teste de verdade mostra (Helios 1.5.0 e 1.6.0).**
- A banda do FEC era descontada do orçamento do PyroWave, que nem usa FEC. A 60 Mbps, cada quadro recebia 95 KB quando cabiam uns 121 KB.
- Havia uma cintilação nas áreas paradas da tela. O controle de taxa do encoder mudava a quantização de blocos que não tinham mudado; a correção entrou no fork do pyrowave.
- Um suposto limite de 45 fps era o conteúdo do teste: a captura da área de trabalho só entrega quadro quando a tela muda.

**4. Medir no aparelho mais fraco.** A bancada era um **Redmi Pad 2** de 8 GB (GPU Mali-G57) no Wi-Fi de 5 GHz, com o PC no cabo. Medindo cada etapa da decodificação, apareceu um custo fixo de uns 9 ms por quadro. Entraram o ritmo de quadros e a gravação do próximo quadro enquanto o anterior decodifica. Também entrou um overlay com banda real, perdas, áudio e eventos de conexão. O PyroWave ficou estável em 1080p no tablet.

**5. O áudio picotava (Helios 1.7.0, Selene 1.4.0).** Picotava com qualquer codec. As capturas no servidor mostravam envio regular, com no máximo 33 ms entre pacotes, mas o tablet ficava de 150 a 210 ms sem receber nada e depois recebia tudo de uma vez.

A causa era o DSCP 56, que joga o áudio na fila "Voice" do Wi-Fi. Num teste de 40 s, o DSCP 56 teve de 3 a 8 travadas acima de 100 ms; o DSCP 40, a mesma classe do vídeo, não teve nenhuma. O padrão virou 40. De quebra, achei uma espera de 100 ms na captura WASAPI que deveria ser de 10 ms. No cliente, uma rajada atrasada deixou de esvaziar a fila inteira de áudio.

## O e-mail

No meio disso, no dia 17, escrevi para o Viktor. Contei o que tinha feito, como tinha feito e com que regras. Começava assim:

> Olá, Viktor, tudo bem?
> Meu nome é Marco Quadros. Sou engenheiro de software há mais de 15 anos e acompanho o seu canal. Você é um dos poucos criadores que sigo que olham com senso crítico para jogos e para o uso de IA, e por isso decidi te escrever.
> Seus dois vídeos sobre streaming de jogos me motivaram a começar um projeto.

Depois vinham os cinco passos acima, a configuração recomendada e o roteiro. Também vinha uma parte que eu considero a mais importante: como usei IA.

## A IA e a regra da bancada

Desenvolvi com o **Claude Code**. A maior parte do trabalho foi com o Sonnet; a otimização de vídeo, com o Fable; o áudio, com o Opus. A regra era uma só: **nada entra sem build local, teste e medição no aparelho real**. O áudio eu testei de ouvido, no tablet. Todo PR tem uma seção dizendo o que a IA fez e o que não foi testado.

Essa regra matou uma ideia de que eu gostava. Testei o FSR 1 no cliente para melhorar a imagem no tablet. Ele custava de 33 a 42 ms por quadro, para um orçamento de 16,6 ms. Ficou registrado como "não vai".

## O vídeo

Em 30 de novembro, o Viktor publicou [9 Projetos Caseiros que Viraram Apps](https://www.youtube.com/watch?v=pX-C0DzH2pE&t=620s), com projetos da comunidade de membros do canal. O Helios e o Selene abrem o vídeo e fecham a lista, no trecho de 10:20 a 12:54.

Ele conta que foi o e-mail que o fez decidir gravar aquele vídeo. Também conta que eu turbinei o Apollo e o Artemis, que gostou de eu ter seguido a mitologia nos nomes e que começar do Sunshine seria começar atrás. Fala do PyroWave, do tablet, da regra de medir tudo e do FSR que eu abandonei. No fim, diz que considera o projeto hoje "na ponta do streaming de jogos em casa", pelos números de latência e de qualidade de imagem e por usar o PyroWave.

Fiquei muito feliz. É o meu primeiro projeto que está saindo da garagem, literalmente: gente de verdade vai usar. E o Viktor testou.

## Depois do e-mail: de 18 a 21 de novembro

O e-mail registrou o projeto num ponto da estrada; a estrada continuou. Em quatro dias saíram mais onze versões estáveis do Helios (até a **v1.18.0**) e quinze do Selene (até a **v1.19.0**). Seguindo a mesma regra, cada ganho só valia se aparecesse em sessões alternadas, versão antiga e versão nova, medidas com a mesma instrumentação. Os principais:

- **Menos espera para mostrar o quadro.** Quando chega um quadro novo, o antigo que ainda esperava é descartado: a espera na fila caiu de 53 para 15 ms. Entregar o quadro assim que chega o último pacote derrubou a montagem de 16,6 para 5,0 ms, com 10% de perda a 20 Mbit/s.
- **Bitrate automático.** O Selene passou a limitar a taxa pela capacidade real do link Wi-Fi. No tablet, a taxa foi de 145 para 52 Mbit/s e o tempo de trânsito, de 15,8 para 7,3 ms.
- **Orçamento de quadro durante a sessão (Helios 1.15.0, Selene 1.17.0).** O cliente avisa o servidor, em tempo real, quanto cabe por quadro. No tablet, em 1080p a 60 fps, a montagem caiu de uns 15 ms para algo entre 4,2 e 7,7 ms, e o orçamento converge em 6 a 8 s. Nessa mesma versão o **PyroWave passou a vir ligado por padrão**.
- **Configuração automática.** O Selene testa até três candidatas e propõe a melhor. O tablet chega sozinho a 1920×1080, 45 fps e uns 40 Mbit/s em 37 s. O meu celular, um POCO X8 Pro Max, chega a 2772×1280, 120 fps e 150 Mbit/s em 27 s, com 100% dos quadros no tempo.
- **Um dispositivo por vez.** Quem toca no host primeiro fica com ele; os outros recebem um aviso de "Host ocupado", e o dono pode retomar a sessão.
- **Interface web nova.** A interface do Helios foi reescrita em React, com 815 testes de unidade e testes ponta a ponta rodando contra o Helios instalado.
- **Só Helios e Selene.** Os nomes Apollo, Artemis e Sunshine saíram dos executáveis, das variáveis e do código. O `sunshine.conf` antigo é migrado sozinho.
- **CI de mantenedor solo.** Promover uma versão a estável caiu de 11,3 minutos para uns 40 segundos no Helios.

Nem tudo deu certo. O alto-falante do Redmi Pad 2 não tem rota de baixa latência na política do fabricante: são 97,5 ms só na saída. Com fone com fio, a latência total cai para 65 ms. Eu podia ter feito um atalho só para esse aparelho, mas a regra é não fazer nada específico de um dispositivo, então fechei a issue sem código.

## Hoje: "bem mais estável" quer dizer o quê

Quer dizer que eu joguei por várias horas no Redmi Pad 2 sem nenhuma travada. A rede é a malha mesh aqui de casa, com roteadores Huawei AX3, o tablet no Wi-Fi de 5 GHz e o PC no cabo. É o mesmo tablet que, no começo, picotava o áudio e travava o vídeo.

Desde 21 de novembro não saiu versão nova. A pausa tem motivo: o lowlat-capture, o PushFPS e uma vontade honesta de jogar um pouco de GTA VI. Logo o projeto volta.

Ainda há coisas abertas, e prefiro listá-las:

- As travadas de uns 140 ms no HEVC em taxas baixas de pacote, que eu atribuí ao driver de Wi-Fi do tablet, continuam sem reprodução, e eu não escrevo correção para o que não consigo reproduzir.
- Duas issues de áudio, sobre a fila de jitter e uma preferência passada errada.
- O Selene ainda não está na Play Store. O build já existe, mas quero algumas melhorias antes.

E tem uma novidade que eu não esperava. Antes do vídeo, os repositórios não tinham nenhuma estrela. Hoje têm estrelas, forks e gente tentando levar o Selene para o webOS, o sistema das TVs LG. Uma dessas pessoas chegou pelo vídeo e abriu um PR com um cliente nativo para webOS. Vou revisar com calma e rodar os mesmos testes, métricas e critérios de qualidade que regem o resto do projeto.

## O que vem agora

Tudo o que melhore a transmissão e a qualidade e evite queda de fps. Também quero deixar a interface do Selene mais moderna e mais fácil de usar.

O objetivo é sentar, ligar e jogar, sem enrolação. É por isso que existe a função que analisa a rede e o aparelho e propõe a melhor configuração. Tem que ser simples, usável e durável.

Se você usa Windows e quer jogar no Android, [baixe o Helios](https://github.com/eumarcodev/Helios-Server/releases) e o [Selene](https://github.com/eumarcodev/Selene-Game-Streaming/releases), teste na sua rede e me conte o que mediu. Contribuições são bem-vindas, com a mesma regra da bancada: se não foi medido, não entra.
