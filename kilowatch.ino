#include <WiFi.h>
#include <HTTPClient.h> // A placa vai servir como um cliente. Ela vai enviar os dados, ou seja, a placa faz a requisicao entregando os dados ao servidor e recebe uma resposta de validacao para continuar o ciclo.
#include <WiFiClientSecure.h> // A diferenca dessa biblioteca para a <HTTPClient.h> e que a Vercel exige criptografia TLS/SSL (HTTPS). A senha (API Key) está em abaixo, mas essa biblioteca e o que permite a conexao segura.
#include <Wire.h> // Serve para controlar a comunicacao I2C na Arduino IDE
#include <Adafruit_GFX.h> // Biblioteca para display
#include <Adafruit_SSD1306.h> // Biblioteca para display
#include "hardware/watchdog.h" // O primeiro passo do projeto e essencial para a placa nao travar em loop eterno de nada
//=====================================================================================================================================//
// Pinos da BitDogLab conforme os pdfs fornecidos do EmbarcaTech e a documentacao oficial do GitHub da BitDogLab
#define LED_R_PIN 13 
#define LED_B_PIN 12
#define BUTTON_A_PIN 5
#define BUTTON_B_PIN 6
#define JOY_Y_PIN 26
#define BUZZER_PIN 21
#define I2C_SDA_PIN 14
#define I2C_SCL_PIN 15
//=====================================================================================================================================//
// Configurações do Display
#define SCREEN_WIDTH 128
#define SCREEN_HEIGHT 64
#define OLED_RESET -1
Adafruit_SSD1306 display(SCREEN_WIDTH, SCREEN_HEIGHT, &Wire1, OLED_RESET);
//=====================================================================================================================================//
// Credenciais e Servidor
const char* ssid = "coloque_aqui_seu_wifi"; // A conexao deve ser 2.4GHz, sugiro usar o notebook ou PC para rotear para a placa
const char* password = "coloque_aqui_a_senha";
const char* serverUrl = "https://kilo-watch.vercel.app/api/telemetria"; // Tambem pode colocar o IP local do seu servidor com o final /api/telemetria
const char* apiKey = "kilo_abc123_senha_super_secreta"; // Apos o dia 30/04/2026 vou mudar a senha e as configuracoes na Vercel, porque e uma pessima pratica expor suas chaves e estou ciente desse erro.
//=====================================================================================================================================//
// Constantes de Medição e Tempo. Assumi 220V porque e o padrao mais comum no Brasil, mas se fosse em SP a tensao mudaria para 110V ou 127V.
const float TENSAO_REDE = 220.0; 
const float LIMITE_CORRENTE_A = 20.0; 
const unsigned long INTERVALO_ENVIO_CONTINUO = 3000; 
const unsigned long INTERVALO_TENTATIVA_WIFI = 10000; 
const unsigned long INTERVALO_ATUALIZACAO_DISPLAY = 500; 
//=====================================================================================================================================//
// Variaveis de Concorrencia e Estado. O buzzer so vai acionar se o joystick estiver fora do centro (corrente > 20A) ao ligar.
volatile bool alarme_ativo = false;
volatile bool alarme_silenciado = false; 
volatile bool alternar_tela = false;
//=====================================================================================================================================//
int pagina_display = 0; 
int falhas_conexao = 0;
unsigned long ultimo_envio_continuo = 0;
unsigned long ultima_tentativa_wifi = 0;
unsigned long ultima_atualizacao_display = 0; 
float ultima_corrente = 0.0;
float ultima_potencia = 0.0;
//=====================================================================================================================================//
// Cliente global para reaproveitar a sessao TLS e reduzir lag. Em um projeto real com o sensor SCT-013 isso e vital, porque recriar a conexao a cada envio trava o microcontrolador e faz perder leituras importantes.
WiFiClientSecure client;

void isr_botao_A() {
  alternar_tela = true; // Sempre ativo
}

void isr_botao_B() {
  alarme_ativo = false; 
  alarme_silenciado = true; // Isso e o que vai silenciar o alarme, mas se nao tiver ligado, entao nao faz nada.
}
//=====================================================================================================================================//
// E a parte do codigo que controla o que vai aparecer no display
void desenharInterface() {
  display.clearDisplay();
  display.setTextSize(1);
  display.setTextColor(SSD1306_WHITE);
  display.setCursor(0,0);
  
  if (pagina_display == 0) {
    display.println("KiloWatch - TELA 1"); // Leitura em "tempo real"
    display.println("-----------------");
    display.printf("Corr: %.2f A\n", ultima_corrente);
    display.printf("Pot : %.2f W\n", ultima_potencia);
    display.println("-----------------");
    if (WiFi.status() == WL_CONNECTED) {
      display.println("Rede: CONECTADA");
    } else {
      display.println("Rede: CAIU! (Buscando)");
    }
  } else {
    display.println("KiloWatch - DIAG");
    display.println("-----------------");
    if (WiFi.status() == WL_CONNECTED) {
      display.print("IP: "); // Mostra o IP da propria placa na rede. Se usar o servidor local, e bom saber que a placa esta na mesma rede.
      display.println(WiFi.localIP());
    } else {
      display.println("IP: Indisponivel");
    }
    display.printf("Falhas HTTP: %d\n", falhas_conexao);
    display.print("Alarme: ");
    display.println(alarme_ativo ? "DISPARADO" : "OK/SILENCIADO");
  }
  display.display();
}
//=====================================================================================================================================//
// Onde o watchdog realmente faz diferenca no projeto, e um dos principais pilares por impedir a falha durante a execucao.
void setup() {
  Serial.begin(115200);
  delay(3000); 

  pinMode(LED_R_PIN, OUTPUT);
  pinMode(LED_B_PIN, OUTPUT);
  pinMode(BUZZER_PIN, OUTPUT);
  pinMode(BUTTON_A_PIN, INPUT_PULLUP);
  pinMode(BUTTON_B_PIN, INPUT_PULLUP);

  attachInterrupt(digitalPinToInterrupt(BUTTON_A_PIN), isr_botao_A, FALLING);
  attachInterrupt(digitalPinToInterrupt(BUTTON_B_PIN), isr_botao_B, FALLING);

  Wire1.setSDA(I2C_SDA_PIN);
  Wire1.setSCL(I2C_SCL_PIN);
  Wire1.begin();
  if(display.begin(SSD1306_SWITCHCAPVCC, 0x3C)) {
    desenharInterface();
  }

  WiFi.begin(ssid, password);
  ultima_tentativa_wifi = millis(); // Onde vai tentar se reconectar, nao informa no display

  
  client.setInsecure(); // Configura o cliente HTTPS no setup para nao realocar memoria depois e impedir travamentos e falhas

  watchdog_enable(8000, 1);
}
//=====================================================================================================================================//
// Essa parte seria o loop principal (abstraindo o int main). Alias, meu VS Code, assim como as extensoes da Raspberry Pi Pico e C/C++ da propria Microsoft, "quebraram" mais ou menos as 02:00 da madrugada no dia 11/04/2026.
void loop() {
  unsigned long tempo_atual = millis();

  watchdog_update();

  if (alternar_tela) {
    alternar_tela = false;
    pagina_display = (pagina_display == 0) ? 1 : 0; 
    desenharInterface();
    ultima_atualizacao_display = tempo_atual; 
  }

  int leitura_raw = analogRead(JOY_Y_PIN);
  int desvio = abs(leitura_raw - 2048);
  ultima_corrente = (desvio / 2048.0) * 30.0;
  ultima_potencia = ultima_corrente * TENSAO_REDE; 

  
  if (tempo_atual - ultima_atualizacao_display >= INTERVALO_ATUALIZACAO_DISPLAY) { // Essa parte limita o gargalo de I2C a 2 frames por segundo 
    ultima_atualizacao_display = tempo_atual;
    desenharInterface();
  }

  if (ultima_corrente > LIMITE_CORRENTE_A) {
    if (!alarme_ativo && !alarme_silenciado) {
      alarme_ativo = true;
    }
  } else {
    alarme_ativo = false;
    alarme_silenciado = false; 
  }
  
  if (alarme_ativo) {
    tone(BUZZER_PIN, 1000); 
    digitalWrite(LED_R_PIN, HIGH); 
  } else {
    noTone(BUZZER_PIN);
    digitalWrite(LED_R_PIN, LOW);
  }

  if (WiFi.status() != WL_CONNECTED) {
    if (tempo_atual - ultima_tentativa_wifi >= INTERVALO_TENTATIVA_WIFI) {
      ultima_tentativa_wifi = tempo_atual;
      Serial.println("Wi-Fi caiu. Tentando reconexao assincrona...");
      WiFi.disconnect();
      WiFi.begin(ssid, password);
    }
  } 
  else if (tempo_atual - ultimo_envio_continuo >= INTERVALO_ENVIO_CONTINUO) {
    ultimo_envio_continuo = tempo_atual;
    digitalWrite(LED_B_PIN, HIGH); 
    
    HTTPClient http;
    http.begin(client, serverUrl); 
    http.addHeader("Content-Type", "application/json");
    http.addHeader("x-api-key", apiKey); 

    char payload[100];
    snprintf(payload, sizeof(payload), "{\"corrente_A\":%.2f,\"potencia_W\":%.2f}", ultima_corrente, ultima_potencia);
    
    int httpResponseCode = http.POST(payload);

    if (httpResponseCode > 0) {
      falhas_conexao = 0;
    } else {
      falhas_conexao++;
      Serial.printf("Erro HTTP: %d\n", httpResponseCode);
    }
    
    http.end();
    digitalWrite(LED_B_PIN, LOW);
  }

  delay(50); 
}