---
title: "LLM local no Linux de ponta a ponta: kernel, Mesa, disco e o clock que a IA disse que não importava"
description: "Um modelo de 35B numa RX 9070 XT com 32 GB de DDR4: Windows contra Linux, Mesa novo, kernel mainline assinado, FUSE, o clock da GPU que eu insisti em medir, um A/B/B/A e a interface gráfica caindo com a GPU no máximo."
pubDate: 2026-12-08
order: 11
tags: ["local-ai", "llama-cpp", "linux", "zorin", "amd", "mesa", "kernel", "benchmark"]
draft: false
---

No [post anterior](/posts/ai-workflow-v2/) eu contei o que um modelo local muda no meu workflow e onde ele não entra. Este é o outro lado do mesmo fim de semana: a máquina. Kernel, Mesa, o disco onde o modelo mora, o clock da GPU e a interface gráfica caindo quando a placa trabalha no limite.

O recorte é proposital: **hardware intermediário**. Uma RX 9070 XT com 16 GB de VRAM, um Ryzen 7 5700X e 32 GB de DDR4-3600. Nada de placa de 32 GB nem servidor. A pergunta é o que dá para tirar de uma máquina que muita gente tem em casa.

## O modelo, e por que sem censura

O modelo é o Qwen4 35B-A3B, numa versão **sem censura** (abliterada: o processo remove as recusas; pelos números de quem publicou, ele recusa 2 de 100 pedidos, contra 97 de 100 do original). Não é por curiosidade. Ele vai ser o atacante do experimento de segurança que eu comentei no [post do repositório do workflow](/posts/ai-workflow-repo/): uma stack escrita por IA, do jeito mais seguro que ela conseguir, contra um modelo local com ferramentas de pentest e rédea solta. Um modelo que recusa "invada este sistema" não serve para isso.

Três detalhes dele explicam quase todos os números deste post:

- **É um MoE:** 256 "especialistas", 8 ativos por token, ~3B de parâmetros trabalhando de cada vez. Os especialistas que não cabem na VRAM ficam na RAM, e **cada token lê ~1,4 GB da DDR4**. Na geração, o gargalo é a banda da memória, não a GPU.
- **A atenção é econômica:** só 10 das 40 camadas têm atenção completa. O KV cache (já explico o que é) ocupa ~20 KB por token, e **400 mil tokens de contexto cabem em ~3,4 GB**.
- **O arquivo tem ~57B de parâmetros, não 35B:** ~20B são uma tabela de embedding n-gram que o llama.cpp lê **do SSD, sob demanda**, 16 linhas por token. Guarde isso, porque vai importar quando o assunto for o disco.

### Q4 ou Q5? A KLD responde

O modelo cheio não cabe, então ele roda quantizado (pesos comprimidos). Para escolher entre Q4 e Q5, eu não quis olhar só a velocidade. A métrica que compara "quanto o modelo comprimido pensa diferente" é a **KLD** (divergência de Kullback-Leibler).

A cada passo, o modelo não escolhe uma palavra: ele dá uma probabilidade para cada token possível ("Paris" 92%, "Lyon" 3%...). A KLD mede o quanto essas probabilidades se afastam das de um modelo de referência, no mesmo texto. Zero é idêntico. Analogia: dois mecânicos diagnosticando o mesmo motor. A perplexidade diz se o mecânico acerta na média; a KLD diz o quanto o palpite ponderado dele (70% vela, 20% bobina, 10% injeção) difere do mecânico de referência, caso a caso.

| Contra o Q5 (4×1024 tokens) | KLD | Mesma primeira escolha | Perplexidade |
|---|---|---|---|
| Q4_K_M | 0,0193 | 95,45% | +0,9% |
| IQ4_XS | 0,0237 | 94,62% | +0,18% |

Em ~1 de cada 20 tokens, o Q4 escolheria outra primeira opção que o Q5, quase sempre uma alternativa próxima. E o Q4 gerou 37,9 tokens/s contra 32,1 do Q5, nas mesmas flags. Ficou o Q4. A ressalva: a KLD mede fidelidade ao modelo de referência, não inteligência na tarefa. O teste que vale é o da tarefa.

## Sexta à noite: o ponto de partida no Windows

Primeiro, o Windows, com o driver mais recente da AMD instalado na época (Adrenalin 26.11.2) e o llama.cpp compilado com as duas opções de backend:

- **Vulkan ganhou do ROCm** na geração: 28,5 contra 23,2 tokens/s.
- **Lote de 2048** triplicou o prefill (a leitura do prompt): de 321 para 819 tokens/s.
- **MTP** (o modelo prevê o token seguinte junto) levou a geração para ~35 a 38 tokens/s.
- **400 mil tokens de contexto funcionam:** com 394.049 tokens, o modelo achou as 3 de 3 "agulhas" escondidas no texto. O prefill levou 33 minutos (197 tokens/s), e a geração com tudo isso no contexto, 18,6 tokens/s.

No sábado eu repeti tudo com a máquina dedicada ao modelo, sem nada aberto além do essencial. Esse é o placar do Windows que vale para comparar:

| Q4_K_M no Windows | |
|---|---|
| Geração, contexto curto | 36,6 tokens/s |
| Prefill de 128k tokens | 580 tokens/s |
| Geração com 128k no contexto | 36,8 tokens/s |
| RAM disponível com o modelo carregado | **0,3 GB** de 32 |

Aquele 0,3 GB é o problema. O experimento de segurança precisa rodar a stack em Docker na mesma máquina (~6 GB), e não cabia.

## Sábado: o mesmo teste no Linux

O Linux é um Zorin OS 18 (base Ubuntu 24.04) em dual boot no mesmo PC. Mesmo build do llama.cpp, mesmas flags, mesmo arquivo de modelo, lido direto da partição NTFS do Windows.

Na primeira rodada, ainda com o kernel e o Mesa que vieram com o sistema (kernel 7.0 e Mesa 25.2.8), o Linux já ganhou no prefill de 128k (637 contra 580) e perdeu na geração com contexto longo (32,5 contra 36,8). E a RAM disponível ficou em **~24 GB**, contra 0,3 no Windows. Já explico por quê.

Aí eu pedi o que me interessava de verdade: **atualizar kernel e Mesa para as últimas versões estáveis e medir de novo**. Uma coisa de cada vez.

### Mesa 26.3.1: +11% a +16% em tudo

O Mesa é o driver de vídeo em espaço de usuário (o RADV é a parte Vulkan dele). Trocar o 25.2.8 pelo 26.3.1, sem mexer em mais nada, deu **+11% a +16% em todas as métricas**. A geração curta do Q4 foi de 35,3 para 40,9 tokens/s, e o prefill de 128k, de 637 para 709. Com isso, o Linux passou o Windows em quase tudo.

Mas, antes do número, vieram duas armadilhas.

**Armadilha 1: os pacotes "kept back".** Depois de adicionar o repositório do Mesa novo, o `apt upgrade` não atualizou nada: os 14 pacotes do Mesa e da libdrm ficaram retidos, porque puxam dependências novas. Precisa instalar explicitamente com `apt install`.

**Armadilha 2: a libdrm da AMD na frente do Mesa.** Com o Mesa novo instalado, o `vulkaninfo` mostrava só o `llvmpipe` (renderização por software). A GPU tinha sumido do Vulkan. O `RADV_DEBUG=startup` apontou a chamada que falhava:

```text
amdgpu: amdgpu_query_sw_info(amdgpu_sw_info_address_prt_wa_control_bit) failed.
```

A causa: a instalação do ROCm da AMD traz um fork próprio da libdrm em `/opt/amdgpu/lib`, e o arquivo `/etc/ld.so.conf.d/20-amdgpu.conf` põe essa pasta **na frente** das bibliotecas do sistema. O Mesa novo carregava a libdrm antiga da AMD, que não tem a consulta que ele usa. O pior: o OpenGL também quebrava para todo processo novo. Os programas abertos continuavam normais, o que escondia o problema, mas **no próximo login o desktop inteiro cairia em renderização por software**.

<details>
<summary>Sintoma, conferência e correção</summary>

```bash
# Sintoma: só o llvmpipe aparece
vulkaninfo --summary
# Qual libdrm o RADV está carregando?
ldd /usr/lib/x86_64-linux-gnu/libvulkan_radeon.so | grep drm
# Testar sem mexer no sistema
LD_LIBRARY_PATH=/lib/x86_64-linux-gnu vulkaninfo --summary
# Correção definitiva
sudo mv /etc/ld.so.conf.d/20-amdgpu.conf{,.disabled} && sudo ldconfig
```

Os símbolos da libdrm de que o runtime do ROCm precisa existem todos na libdrm do sistema (conferido com `nm -D`), mas o ROCm não foi testado em execução depois da troca. Uma atualização dos pacotes da AMD pode recriar o arquivo.

</details>

A correção definitiva eu apliquei com o meu sudo. O agente nunca teve a senha.

Uma lembrança que veio junto: anos atrás, um notebook com GPU NVIDIA e GPU integrada Intel travava por causa da disputa entre as duas. Foram horas compilando driver, lendo man e milhares de linhas de log, e levou um fim de semana inteiro até ele ficar estável no Debian da época, pronto para trabalhar na segunda. A armadilha da libdrm, desta vez, foi do sintoma à causa e à correção em alguns minutos.

### Kernel 7.3.8 mainline, assinado, com o Secure Boot ligado

O kernel assinado que o Ubuntu 24.04 oferece para no 7.0. O 7.3.8 existe no repositório mainline, mas **sem assinatura de Secure Boot**. O agente me deu três caminhos: ficar só com o Mesa, desligar o Secure Boot, ou assinar o kernel com uma chave minha. Escolhi assinar. A cadeia de confiança do boot pesou mais que a conveniência.

Fazia anos que eu não assinava um kernel. O que às vezes levava horas, desta vez saiu em minutos, com a IA como teammate. Ela baixou o 7.3.8, conferiu o SHA256 e a assinatura GPG, e desviou de duas armadilhas:

- **`run-parts: missing operand`.** Os pacotes mainline de hoje chamam o `run-parts` com duas pastas, e o do Ubuntu 24.04 só aceita uma. A instalação da imagem falhava no meio, com só os módulos instalados. Solução: reempacotar só os scripts de controle do `.deb`, tirando a segunda pasta, e conferir com `cmp` que os arquivos do kernel ficaram idênticos ao original verificado.
- **A chave errada.** O Ubuntu já tem uma chave MOK para o DKMS, mas ela só vale para módulos (o uso dela é marcado assim no certificado), e o shim recusa essa chave para dar boot. Foi preciso uma chave nova, só para assinar código: `sbsign` para assinar, `sbverify` para conferir e `mokutil --import` para registrar.

O que continuou comigo: decidir mexer na cadeia de confiança do boot e confirmar a chave na tela azul do MokManager, no reboot. Montar a sequência e desviar das armadilhas era a parte chata, e foi a parte que a IA encurtou.

O 7.3.8 deu boot assinado, com o Secure Boot ligado, e o Vulkan e o OpenGL funcionando. E aí veio o número:

| Q4_K_M | Kernel 7.0 | Kernel 7.3.8 |
|---|---|---|
| Geração curta | 40,9 | 42,0 |
| Prefill de 128k | 709 | **602 (−15%)** |

O kernel mais novo **piorou** o prefill: −15% no Q4, −19% no Q5. Comparei as configurações dos dois kernels (frequência do timer, preempção, páginas grandes, FUSE, IOMMU, mitigações), e eram iguais. Era hora de caçar o culpado.

## A caça ao culpado, com os erros à mostra

### Suspeito 1: o disco

O modelo estava sendo lido da partição NTFS do Windows. No Linux, o NTFS roda por **FUSE**: um sistema de arquivos que é um programa comum, fora do kernel. Cada leitura sai do kernel, passa pelo programa e volta. Para leitura grande e sequencial, quase não pesa (2,2 GB/s a frio). Para leitura pequena e aleatória, pesa muito. E aquela tabela n-gram lida do SSD, 16 linhas por token, é exatamente leitura pequena e aleatória.

A suspeita era minha, e vinha de experiência: já tive problema de lentidão por overhead de protocolo de transferência. Copiei o modelo para o ext4 (com o SHA256 conferido) e medi num microbenchmark:

| Kernel 7.3.8, mesmo modelo e flags | NTFS (FUSE) | ext4 | Ganho |
|---|---|---|---|
| Prefill com 64k de contexto | 392 a 400 | 613 a 661 | +55% a +65% |
| Prefill com os pesos já na RAM | 604 | 1.633 | +170% |
| Geração | 30,0 | 35,4 | +18% |

Parecia o culpado. **Não era.** No texto real, o prefill de 128k deu o mesmo nos dois discos: 607 no ext4 contra 602 no NTFS. O microbenchmark usa tokens aleatórios, que caem sempre em linhas frias da tabela n-gram. Num texto de verdade, as linhas usadas esquentam logo no começo e passam a vir da RAM.

O ext4 ficou, porque ganha onde o FUSE dói: na partida fria e quando o sistema precisa reler pesos do disco. Mas a queda do 7.3.8 não vinha dali. Lição: microbenchmark serve para isolar uma causa, e o número que decide é o da carga real.

### Suspeito 2: o perfil de energia da GPU

Olhando a GPU durante o prefill: **88% ocupada, mas a ~1,5 GHz e ~97 W**, a 55 °C. Essa placa (uma Taichi, com teto de 340 W) aguenta 2,57 GHz. Não era temperatura nem limite de consumo: era o gerenciamento de energia segurando o clock.

O driver amdgpu tem perfis de energia (padrão, 3D, economia, vídeo, VR, COMPUTE). O COMPUTE não é overclock: pede ao firmware que sustente o clock em carga de computação. Liguei e medi: o clock **nem se mexeu** (1552 contra 1574 MHz). O prefill de 64k ficou igual (613 contra 613).

### O erro da IA: "o clock não importa"

Com esses dois resultados, o agente concluiu que a GPU não estava presa pelo perfil, e sim **esperando dados**: pesos vindos da DDR4 pelo PCIe e trabalho da CPU. O "88% ocupada" incluiria essa espera, e o firmware estaria certo em não subir o clock. Conclusão dele: o clock não importa.

Eu não aceitei. Se eu paguei pelo hardware, ele vai trabalhar no máximo, e 1% melhor é melhor que nada. Pedi para travar a GPU no nível de energia máximo de fábrica (`power_dpm_force_performance_level=high`: sem overclock, sem mexer em tensão nem no teto de 340 W) e medir.

| Q4 no ext4, kernel 7.3.8 | Clock `auto` | Clock `high` | Ganho |
|---|---|---|---|
| Clock médio sob carga | 1552 MHz, 95 W | 2485 MHz, 160 W | |
| Geração curta | 43,0 | 47,3 | +10% |
| Prefill de 4k | 776 a 820 | 899 a 957 | +16% |
| Prefill de 128k | 607 | 696 | +15% |
| Geração com 128k no contexto | 38,0 | 40,6 | +7% |
| Prefill com 64k de contexto | 613 | 787 | **+28%** |

**De +7% a +28%.** Pico de 257 W e junção máxima de 66 °C, longe do limite. Só os testes presos ao PCIe não ganharam.

A conclusão do agente estava errada para a parte da atenção. O modo `auto` do RDNA4 sobe o clock pela carga média, e o prefill de LLM vem em rajadas: calcula, espera dados, calcula. O firmware não sobe o clock a tempo. A GPU esperava dados em parte do tempo, sim, mas no resto ela trabalhava com o freio de mão puxado.

Esse é o momento do fim de semana de que eu mais gosto: o humano desconfiou, mediu, e o número ganhou da teoria.

## A/B/B/A: o kernel era inocente (quase)

Faltava responder a pergunta original: por que o 7.3.8 caiu? Para isso, usei um método que eu já uso em análise de performance, o **A/B/B/A**.

Muita coisa muda sozinha ao longo de uma medição: o cache de disco esquenta, a temperatura sobe, um processo em segundo plano acorda. Se você mede A e depois B, qualquer deriva parece efeito de B. Medindo A, B, B e A, a deriva cai igual nos dois lados e se cancela na média. E o par B/B do meio mostra se o próprio teste se repete.

A ordem: kernel 7.3.8 com clock `auto` (A), 7.3.8 com `high` (B), reboot, 7.0 com `high` (B), 7.0 com `auto` (A). O fator clock fica em A/B/B/A, e o fator kernel fica em blocos.

| Q4, ext4, Mesa 26.3.1 | 7.3.8 `auto` | 7.3.8 `high` | 7.0 `high` | 7.0 `auto` |
|---|---|---|---|---|
| Clock médio sob carga | **1552 MHz, 95 W** | 2485 MHz, 160 W | 2411 MHz, 121 W | **2514 MHz, 186 W** |
| Prefill com 64k de contexto | **613** | 787 | 791 | **804** |
| Prefill de 128k | **607** | 696 | 703 | **707** |
| Geração curta | 43,0 | 47,3 | 47,2 | 44,2 |
| Geração com 128k no contexto | 38,0 | 40,6 | 37,8 | 37,9 |

O par do meio responde: **com o clock travado em `high`, os dois kernels empatam** (787 contra 791, 696 contra 703, 47,3 contra 47,2). A queda era uma regressão no gerenciamento de energia do amdgpu do 7.3.8 para esta geração de GPU: no `auto`, ele deixa a placa em ~1,55 GHz nas rajadas do prefill, e o 7.0 sobe para ~2,5 GHz.

E o `high` vale também no 7.0: +7% na geração curta (44,2 para 47,2), porque as rajadas da geração são curtas demais para o `auto` acompanhar.

Outros cuidados que valeram aqui: o mesmo binário, as mesmas flags e os mesmos prompts em todas as rodadas; esvaziar o cache de disco antes de cada rodada ou anotar o estado dele; usar as últimas 4 de 8 chamadas, descartando o aquecimento; e preferir microbenchmark repetível (variação de ±0,2 a ±4 tokens/s) a uma única medida longa.

### A decisão: voltar para o kernel 7.0

Com o empate, o 7.3.8 não trazia ganho nenhum, e o 7.0 tem o que ele não tem: assinatura da Canonical, atualizações de segurança e o lockdown do kernel ligado com o Secure Boot (o mainline não liga). No domingo, eu decidi: **7.0 como padrão, limpar o resto**. Os outros kernels foram removidos, e a chave MOK que eu tinha criado foi apagada (mais uma confirmação na tela azul, no boot seguinte). Conferido depois do reboot: Secure Boot ligado, só a chave da Canonical registrada.

Segurança e atualizações valem mais que um kernel novo sem ganho.

O clock `high` e o perfil COMPUTE ficaram fixos por uma regra do udev, aplicada a cada boot. Um detalhe que custou uma tentativa: o nível tem que ser escrito **antes** do perfil, porque escrever o nível zera o perfil. O custo é real: a placa gasta mais energia e esquenta mais parada, porque a memória fica no clock máximo. Eu aceitei. A placa tem três ventoinhas e foi projetada para isso.

## Motor a combustão: por que o hardware "frio" não rende

Tem dois "frios" diferentes nesta história, e uma analogia de motor a combustão ajuda a separar.

1. **Dados frios = motor frio de manhã.** Óleo grosso, a injeção segura o giro, e o carro anda amarrado até aquecer. Aqui: na primeira resposta, os pesos ainda estão no SSD e são lidos aos poucos. A primeira geração do Q4 saiu a 16,8 tokens/s; depois de aquecido, ~41. Uma volta no quarteirão (um prompt de aquecimento) e o motor rende tudo.
2. **Clock em `auto` = câmbio automático no modo econômico.** Ele troca de marcha cedo e mantém o giro baixo. Você pisa, ele demora para reduzir, e o turbo ainda não encheu. O prefill é um anda e para, como trânsito de cidade: o modo eco nunca deixa o giro subir.
   - **`high` = modo sport**, com o giro sempre alto e o motor pronto para a próxima acelerada. Ganho de +7% a +28%. O custo é o mesmo do carro: gasta mais parado.
   - **COMPUTE sozinho = trocar o mapa da injeção e deixar o câmbio no eco.** Quase nada mudou.
   - **PCIe e DDR4 = mangueira de combustível fina.** Não adianta acelerar se o combustível (os pesos vindos da RAM) não chega mais rápido. Por isso os testes presos ao PCIe não ganharam com o `high`.

Uma ressalva para a analogia não ensinar errado: no motor, frio é ruim por causa da temperatura. No chip, é o contrário: silício mais frio sustenta clock maior. O frio que atrapalha aqui é o dos dados e o do clock parado, não a temperatura. A junção ficou entre 55 e 66 °C.

## Três caches, e a RAM que "some" no Windows

"Cache" aparece três vezes neste post, com três sentidos:

- **Cache de páginas (disco para RAM).** É o frio e quente da analogia: na primeira leitura, o modelo vem do SSD; depois, fica na RAM. O mesmo prefill deu 463 tokens/s frio e 1.058 logo em seguida.
- **KV cache.** Para cada token lido, o modelo guarda chaves e valores da atenção, para não refazer a conta no próximo token. Cresce com o contexto (os ~20 KB por token do começo). É por isso que ler o prompt (prefill) é a parte cara, e a geração reaproveita o que já foi lido.
- **Reaproveitamento de prefixo.** Se o começo do prompt é igual ao da chamada anterior, o servidor reaproveita o KV cache já calculado. Medido aqui: com 392 mil tokens no cache, a resposta seguinte saiu em **19 segundos**, contra **33 minutos** para processar tudo do zero. É o mesmo princípio do cache de prompt dos modelos da nuvem, que no [post anterior](/posts/ai-workflow-v2/) poupou ~90% do custo.

E a RAM. No Windows, com o modelo carregado, sobravam 0,3 GB, e o processo tinha 19,8 GB de memória privada. No Linux, sobravam ~24 a 26 GB. O motivo: os especialistas que ficam na CPU são páginas do arquivo do modelo mapeadas na memória (mmap). Dos 16,1 GB que o processo ocupava, **15,8 GB eram páginas de arquivo** e só 0,35 GB, memória própria. Para o kernel, são páginas limpas: ele pode descartá-las e reler do disco quando precisar, então elas contam como disponíveis.

No Windows, o mesmo build, com as mesmas flags e o mesmo aviso de mmap ligado, tinha ~20 GB de memória comprometida de verdade. A causa não foi isolada. A hipótese mais forte é o driver Vulkan do Windows mantendo cópias na memória do sistema, ou transbordando a VRAM, que estava no limite, para a memória compartilhada da GPU. Isso também explicaria por que o IQ4_XS desabava com 128k só no Windows (375 a 394 tokens/s de prefill, contra 647 a 718 no Linux).

**A ressalva que importa: disponível não é o mesmo que livre.** Se o Docker usar essa RAM, o kernel descarta pesos, e cada token volta a lê-los do disco. A degradação é gradual, em vez de o sistema ficar sem memória, e é aí que o ext4 compensa: reler do disco nativo é mais rápido que pelo FUSE. Para garantir o desempenho a qualquer custo, existe o `--mlock`, e aí as páginas deixam de ser descartáveis.

## Domingo: a interface gráfica caiu

Com tudo afinado, duas vezes, com o modelo gerando pesado, a sessão do Zorin **caiu do nada** e voltou para a tela de senha. No log, o gnome-shell (a interface gráfica) tinha recebido um SIGKILL sem remetente:

```text
org.gnome.Shell@wayland.service: Main process exited, code=killed, status=9/KILL
```

Nenhum log de falta de memória, nenhum reset da GPU. A investigação foi descartando uma suspeita por vez: memória, GPU, o próprio harness que chamava o modelo, até um PID reaproveitado. Depois, montamos um rastreador de sinais com bpftrace para pegar quem mandava o kill. O detalhe que fechou a explicação: o log do servidor do modelo tinha sido escrito pela última vez **no mesmo segundo da queda**.

A explicação mais provável, para quem não vive de kernel: a interface tem um "funcionário" com prioridade máxima, que atualiza a tela (uma thread de tempo real). Para ele não travar o computador, o kernel impõe uma regra: **no máximo 200 ms trabalhando sem pausa**. Com a GPU ocupada pelo modelo, esse funcionário fica esperando a GPU, estoura o prazo, e o kernel o demite na hora, levando a sessão junto. É o corte de giro da injeção: passou do limite, corta, mesmo que o motor só estivesse tentando acompanhar.

A correção é uma linha, que tira esse funcionário do regime de tempo real:

```ini
# ~/.config/environment.d/90-mutter-kms-thread.conf
MUTTER_DEBUG_KMS_THREAD_TYPE=user
```

E um tropeço honesto: **a primeira tentativa não pegou.** Esse arquivo só é lido quando o gerenciador de serviços do usuário (`systemd --user`) inicia, e ele não reinicia no logout se algum processo do usuário continua vivo. Aqui, o serviço do harness ficou rodando. Resolvido com `systemctl --user set-environment` e mais um logout. Para conferir, vale olhar o ambiente do processo e se alguma thread do gnome-shell ainda está em tempo real:

```bash
tr '\0' '\n' < /proc/$(pgrep -x gnome-shell)/environ | grep MUTTER
ps -L -o tid,cls,rtprio,comm -p $(pgrep -x gnome-shell)
```

Depois disso, a sessão aguentou **155 segundos de carga máxima** (prefill de 68.518 tokens a 835 tokens/s e mais 3.000 tokens gerados a 40,9 tokens/s), sem queda e com o mesmo processo da interface do começo ao fim. Para ser transparente: o rastreador nunca chegou a capturar o kill vindo do kernel. A causa é a explicação mais provável, não uma prova. A correção funcionou no teste, e o rastreador ficou ligado para a próxima vez.

A lição é a que eu levo do fim de semana inteiro: **o modelo local disputa a GPU com a própria tela.** Numa máquina só para IA, sem interface ou com a tela em outra GPU, isso nem acontece. Num desktop, é preciso ajustar o sistema inteiro, não só o modelo.

## O harness também faz parte da máquina

Uma última peça, que liga este post ao anterior. Com o servidor afinado, os harnesses (os programas que conversam com o modelo e executam as ferramentas) rodaram a bateria de código durante a noite. A velocidade do llama.cpp ficou entre ~33 e ~36 tokens/s o tempo todo, nos três. O servidor não foi o gargalo.

O que muda é o que cada harness pede ao modelo. Num modelo local, **cada token de prompt é prefill pago com tempo de GPU**: o prompt de sistema de um harness grande custa ~50 segundos antes da primeira palavra, e o de um enxuto, 5 a 10 segundos. Multiplique por dezenas de passos numa tarefa. Os placares, e quanto o mesmo modelo muda só trocando o harness, estão no [post anterior](/posts/ai-workflow-v2/).

## O placar: Windows contra Linux

O mesmo PC, o mesmo modelo (Q4_K_M), o mesmo build e as mesmas flags. Windows com o Adrenalin 26.11.2, o driver mais recente da AMD na época; Linux com o kernel 7.0, o Mesa 26.3.1, o modelo no ext4 e o clock `high`.

| Q4_K_M | Windows | Linux | Diferença |
|---|---|---|---|
| Geração, contexto curto | 36,6 | **47,3** | +29% |
| Prefill de 128k | 580 | **~700** | +21% |
| Geração com 128k no contexto | 36,8 | 37,8 a 40,6 | +3% a +10% |
| RAM disponível com o modelo carregado | 0,3 GB | **~24 GB** | |

As ressalvas: o Windows foi medido sem o perfil de clock fixo que o Linux ganhou no caminho, e a causa da memória no Windows não foi isolada. Como a comparação é do que cada sistema entrega afinado, eu fico com ela. Mas ela não diz que o Windows não pode chegar perto.

O que cada passo rendeu, no Linux:

- **Mesa novo:** +11% a +16% em tudo. O maior ganho por menos esforço.
- **Clock `high`:** +7% a +28%. O ganho que a IA disse que não existia.
- **Disco ext4:** nada no texto aquecido, muito na partida fria. Vale mesmo assim.
- **Kernel mais novo:** nada, depois de travar o clock. Voltei para o assinado pela Canonical.
- **Correção da interface:** a diferença entre a máquina cair e não cair.

## E agora?

O modelo local roda rápido, cabe junto com o Docker na RAM e não derruba mais a interface. A infraestrutura do experimento de segurança está pronta. Falta o experimento.

O próximo post é sobre o outro lado do fim de semana: como montar um benchmark de agentes em que dá para confiar, com todos os tropeços do juiz.

O que eu levo deste: a teoria, minha e da IA, errou duas vezes. O FUSE parecia o culpado e não era; o clock parecia inútil e rendeu 28%. Nas duas vezes, quem decidiu foi o número.
