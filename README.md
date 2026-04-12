# ⚡ KiloWatch: Sistema IoT de Telemetria Elétrica
> **Gráfico Recebendo Informações**
![Capa do Projeto](./kilowatch/public/grafico.png)
   

> **Autor:** Gustavo Matos Costa (Graduando em Administração de Empresas - UECE | Técnico em Eletrotécnica)

> **Projeto Final - EmbarcaTech**

O **KiloWatch** é uma Prova de Conceito (PoC) de um medidor de energia inteligente. Ele processa simulações de anomalias elétricas na borda e exibe o consumo e os custos operacionais em tempo real por meio de um servidor conectado. Todo o hardware é validado e operado fisicamente na plataforma **BitDogLab** (Raspberry Pi Pico W).

---

## 📟 1. Arquitetura de Hardware e Firmware

A lógica na borda foi desenvolvida em C++ (Arduino IDE / Core Earle Philhower) utilizando uma arquitetura concorrente não-bloqueante (Não usei `delay()`).

### Pinagem e Periféricos (RP2040)
* **Joystick (Eixo Y - GP26 / ADC0):** Emula o sensor SCT-013. O desvio do eixo central simula uma corrente de 0A a 30A.
* **Buzzer (GP21 - PWM):** Atuador sonoro acionado automaticamente se a corrente ultrapassar 20A.
* **Botão A (GP5):** Interface (IHM) para alternar o display OLED entre Visão de Operação e Visão de Diagnóstico.
* **Botão B (GP6):** Acesso à trava de reconhecimento (*Acknowledge Lock*), silenciando o alarme da anomalia atual sem interromper a telemetria.
* **LED RGB:** Azul (GP12) pisca a cada pacote HTTP enviado. Vermelho (GP13) acende durante alarme ou falha de rede.
* **Display OLED (GP14/GP15):** Feedback visual operando no barramento físico `I2C1`.

### Módulos de Resiliência
* **Auto-Reconnect:** A placa tenta se reconectar a redes perdidas a cada 10 segundos, silenciosamente, sem paralisar a leitura de sensores.
* **Watchdog Timer (WDT):** Configurado via hardware para 8 segundos. Previne o congelamento da placa durante falhas de *Handshake TLS* na pilha TCP/IP.

---

## 🌐 2. Back-end e Front-end (Next.js)

O processamento em nuvem foi construído com **Next.js (App Router)**, hospedado na **Vercel** e estilizado com **Tailwind CSS**.

### API do tipo REST
O endpoint principal (`/api/telemetria`) recebe os pacotes via POST.
* **Autenticação:** A rota exige validação via chave de API (`x-api-key`) no cabeçalho da requisição para prevenir injeção de dados corrompidos.
* **Tempo Real:** Utiliza-se a diretiva `export const dynamic = 'force-dynamic'` para neutralizar o cache estático agressivo do Next.js 14.

### Front-end e Renderização
A Curva de Consumo é gerada pela biblioteca SVG **Recharts**. Para garantir a estabilidade visual:
* Foi isolado o *Server-Side Rendering* (Renderização do lado do Servidor) via variável de estado, impedindo cálculos de dimensão cegos no servidor.
* Caixas de corte e limites de eixo (`width`, `height` e margens absolutas) foram engessadas para evitar que números na casa dos milhares de Watts esmaguem os gráficos responsivos.

---

## ⚙️ 3. Como Configurar e Executar

### Etapa Web (Servidor Local)
Caso deseje rodar a interface de telemetria localmente em vez de usar a versão em produção da Vercel:

1. Abra o terminal na raiz da aplicação web e instale as dependências:
    ```
    cd kilowatch
    npm install
    ```
2. Inicialize o servidor de desenvolvimento:
    ```
    npm run dev
    ```

### Etapa Embarcada (C++)
1. Na Arduino IDE, instale as bibliotecas `Adafruit GFX Library` e `Adafruit SSD1306`.
2. Abra o arquivo do firmware e configure as credenciais de rede e comunicação:
    ```
    const char* ssid = "SEU_WIFI";
    const char* password = "SUA_SENHA";
    const char* serverUrl = "[https://kilo-watch.vercel.app/api/telemetria](https://kilo-watch.vercel.app/api/telemetria)"; //(Se quiser enviar para o servidor local deve substituir por https://IP_ABERTO_LOCALMENTE/api/telemetria)
    const char* apiKey = "kilo_abc123_senha_super_secreta"; //(A senha não será mais aceita pelo servidor da Vercel a partir do dia 30/04/2026)
    ```
3. Segure o botão `BOOTSEL` da placa BitDogLab, conecte via USB e faça o upload do código compilado.
4. Assim que a placa iniciar, tentará se conectar ao Wifi.
5. Assim que se conectar, o LED vermelho vai acender e o buzzer vai acionar, pois a posição do joystick fará com que a placa entenda que ultrapassou os 20A.
6. Aperte o botão B para desligar o buzzer.
7. No display ao apertar o botão A, o display vai mudar e mostrar o IP, ao qual ela estaria tentando se conectar. Caso queira conectá-la localmente.

> **Placa Desconectada**
![Placa desconectada](./kilowatch/public/desconectada.jpeg)

> **Placa Alarmando**
![Placa Conectada com buzzer ligado](./kilowatch/public/buzzer_ligado.jpeg)

> **Placa Enviando Informações**
![Placa enviando informação](./kilowatch/public/conectada.jpeg)

---

## 🔀 4. Fluxograma do Sistema

O diagrama ilustra o fluxo de dados do sistema, desde a aquisição da voltagem pelo conversor A/D até as respostas dos atuadores (Buzzer/LED) e a transmissão HTTPS para a Vercel.
```mermaid
flowchart TD
    %% Início
    START((Ligar BitDogLab)) --> INIT[Inicializar Pinos, I2C e Watchdog]
    INIT --> WIFI_ASYNC[Tentar Conexão Wi-Fi Assíncrona]
    
    %% Início do Loop
    WIFI_ASYNC --> LOOP{Loop Principal}
    
    %% Aquisição e Tratamento
    LOOP --> LER_ADC[Ler ADC do Joystick GP26]
    LER_ADC --> CALC_CORRENTE[Calcular Módulo e Converter para Corrente]
    CALC_CORRENTE --> CALC_POT[Calcular Potência W]
    
    %% Lógica de Anomalia e Atuadores
    CALC_POT --> CHECK_CORRENTE{Corrente > 20A?}
    
    CHECK_CORRENTE -- Sim --> CHECK_MUTE{Acknowledge Lock Ativo?}
    CHECK_MUTE -- Não --> ALARME_ON[Disparar Buzzer e Ligar LED Vermelho]
    CHECK_MUTE -- Sim --> ALARME_MUTE[Manter LED Vermelho aceso / Buzzer Mudo]
    
    CHECK_CORRENTE -- Não --> ALARME_OFF[Desativar Buzzer e LED Vermelho]
    
    %% Interface e Rede
    ALARME_ON --> UPDATE_OLED[Atualizar Display OLED]
    ALARME_MUTE --> UPDATE_OLED
    ALARME_OFF --> UPDATE_OLED
    
    UPDATE_OLED --> CHECK_WIFI{Wi-Fi Conectado?}
    CHECK_WIFI -- Não --> MODO_ECO[Agendar Reconexão Modo Eco]
    
    CHECK_WIFI -- Sim --> CHECK_TIMER{Intervalo de 3s atingido?}
    CHECK_TIMER -- Sim --> HTTP_POST[Montar JSON e Enviar HTTP POST]
    HTTP_POST --> PISCAR_LED[Piscar LED Azul]
    
    CHECK_TIMER -- Não --> FEED_WDT[Alimentar Watchdog]
    MODO_ECO --> FEED_WDT
    PISCAR_LED --> FEED_WDT
    
    %% Retorno 
    FEED_WDT --> END_LOOP((Retorna ao início do Loop))
```

## 🤖 5. Indicação do Uso de Inteligência Artificial

Em conformidade com as diretrizes do edital EmbarcaTech, declaro o uso de Inteligência Artificial como "copiloto" nas seguintes tarefas:
* **Auxílio na instalação e busca das bibliotecas no Arduino IDE:** Fui assistido na escolha da biblioteca correta para o display e outras bibliotecas que permitiam escrever código para a Raspberry pi Pico W no Arduino IDE.
* **Auxílio na documentação**: Com ajuda de IA, alguns comentários foram modificados para melhor entendimento no código. Na documentação foram adicionados ícones e recebi ajuda na geração e organização do fluxo feito em mermaid.
* **Identificação de problemas e riscos**: Interagindo com IA, enquanto ia adicionando funcionalidades no código, dava e pedia exemplos de problemas e falhas que poderiam ocorrer devido à logica do código e limitações da placa e servidor, a fim de identificar o problema e com ajuda da IA, escolher a solução mais favorável, dentro das minhas capacidades técnicas atuais e prazo de entrega.
* **Auxílio na User Interface do site**: Recebi auxílio da IA na escolha de posições dos cards e limites do gráfico em relação à tela do usuário. E também na linha que conecta os pontos no gráfico.
* **Roteiro**: Solicitei auxílio na escolha de palavras, separação e ordem dos tópicos do vídeo abaixo.
---

## 🎯 6. Conclusão e Trabalhos Futuros

* **Resultados Alcançados:** A PoC atingiu o objetivo dadas as limitações, tanto de capacidade técnica e de tempo. O microcontrolador processou o sinal modular do ADC (simulando um TC) e disparou alertas de sobrecarga (<20A) em milissegundos. A telemetria foi enviada, decodificada e plotada com sucesso no painel web.
* **Dificuldades Enfrentadas:** A barreira crítica foi a concorrência no microcontrolador *single-core*. O tempo necessário para realizar o *Handshake TLS* exigido pela Vercel congelava o *loop* principal. Isso demandou a refatoração total da comunicação Wi-Fi para operar de forma assíncrona com instanciamento otimizado do `WiFiClientSecure`.
* **Melhorias Futuras:** Para aplicação em quadros de distribuição reais, o joystick será substituído por um SCT-013 com circuito acoplador de offset AC/DC e leitura por um conversor analógico-digital dedicado (ADS1115). Na rede, a pilha HTTP será migrada para o protocolo **MQTT**, garantindo comunicação bidirecional com menor latência. Para o cálculo de potência real e RMS na próxima iteração do hardware, a arquitetura prevê a integração do módulo de tensão ZMPT101B operando em conjunto com o SCT-013, eliminando a dependência de tensão presumida. E por fim seria mais seguro o Nest.js para deixar o Backend mais robusto. 

---

## 📹 7. Apresentação e Demonstração

Registro prático do ciclo de comunicação ponta a ponta.

▶️ **[Assistir Vídeo Demonstrativo no YouTube]([COLOQUE_SEU_LINK_AQUI](https://www.youtube.com/watch?v=ecYvaDUKU0U))**
