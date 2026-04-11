import { NextResponse } from 'next/server';

// O Next.js 14 tem um cache estático extremamente "agressivo" por padrão.
// Sem essa diretiva 'force-dynamic', a Vercel congela a resposta do GET no momento do deploy.
// Isso obriga o servidor a rodar a função "ao vivo" a cada requisição, garantindo o tempo real.
export const dynamic = 'force-dynamic'; 

// ==============================================================================================
// DÉBITO TÉCNICO CONSCIENTE (MEMÓRIA VOLÁTIL): 
// Como isso é uma PoC, estamos guardando o estado na RAM da instância Node.js (variáveis globais).
// Na Vercel (Serverless), se a "Lambda" adormecer por inatividade (Cold Start), esses dados zeram.
// Em um ambiente de produção industrial, trocaríamos essas variáveis por chamadas a um Redis ou PostgreSQL.
// ==============================================================================================
let ultimaLeitura = { corrente_A: 0.0, potencia_W: 0 };
let consumo_total_kwh = 0.0; 
let ultima_atualizacao = Date.now();

let historico = []; 

// O front-end (page.js) faz polling (fetch a cada 2s) nesta rota para atualizar a tela.
export async function GET() {
    return NextResponse.json({
        ...ultimaLeitura,
        consumo_total_kwh: consumo_total_kwh,
        historico: historico 
    }, { status: 200 });
}

// Rota onde a placa BitDogLab "bate" para entregar os dados.
export async function POST(request) {
    try {
        const dados = await request.json();
        const agora = Date.now();

        // 1. INTEGRAÇÃO FINANCEIRA (Edge to Cloud): 
        // A placa manda apenas a potência instantânea (W). É o servidor na nuvem que calcula 
        // a fração de horas e acumula o kWh. Isso alivia o microcontrolador de fazer conta de ponto flutuante contínua.
        const delta_horas = (agora - ultima_atualizacao) / (1000 * 60 * 60);
        const potencia_kw = (dados.potencia_W || 0) / 1000;
        consumo_total_kwh += (potencia_kw * delta_horas);

        // 2. ATUALIZAÇÃO DE ESTADO
        ultimaLeitura = {
            corrente_A: dados.corrente_A || 0,
            potencia_W: dados.potencia_W || 0
        };
        ultima_atualizacao = agora;

        // Formata a hora exata da chegada do pacote (Ex: "14:32:05") para o Eixo X do gráfico
        const hora_formatada = new Date(agora).toLocaleTimeString('pt-BR', { hour12: false });

        // Adiciona o novo ponto no gráfico
        historico.push({
            tempo: hora_formatada,
            potencia: ultimaLeitura.potencia_W
        });

        // 3. PROTEÇÃO CONTRA MEMORY LEAK (Vazamento de Memória)
        // O filtro de segurança: Apaga o ponto mais antigo se passar de 30 amostras.
        // Se a placa ficar ligada mandando dados a cada 3 segundos infinitamente, a matriz engoliria a RAM
        // do servidor e causaria um crash (Out of Memory). Limitamos a janela visual a 90 segundos.
        if (historico.length > 30) {
            historico.shift();
        }

        return NextResponse.json({ status: "sucesso" }, { status: 200 });

    } catch (error) {
        // Se a placa mandar um JSON corrompido (ex: perdeu pacote no Wi-Fi), o back-end não crasha.
        return NextResponse.json({ erro: "Falha ao processar dados" }, { status: 500 });
    }
}