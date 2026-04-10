import { NextResponse } from 'next/server';

let ultimaLeitura = { corrente_A: 0.0, potencia_W: 0 };
let consumo_total_kwh = 0.0; 
let ultima_atualizacao = Date.now();

// A nova lista que vai alimentar o eixo X (Tempo) e Y (Valor) do gráfico
let historico = []; 

export async function GET() {
    return NextResponse.json({
        ...ultimaLeitura,
        consumo_total_kwh: consumo_total_kwh,
        historico: historico // Enviando a lista para o front-end
    }, { status: 200 });
}

export async function POST(request) {
    try {
        const dados = await request.json();
        const agora = Date.now();

        const delta_horas = (agora - ultima_atualizacao) / (1000 * 60 * 60);
        const potencia_kw = (dados.potencia_W || 0) / 1000;
        consumo_total_kwh += (potencia_kw * delta_horas);

        ultimaLeitura = {
            corrente_A: dados.corrente_A || 0,
            potencia_W: dados.potencia_W || 0
        };
        ultima_atualizacao = agora;

        // Formata a hora exata da chegada do pacote (Ex: "14:32:05")
        const hora_formatada = new Date(agora).toLocaleTimeString('pt-BR', { hour12: false });

        // Adiciona o novo ponto no gráfico
        historico.push({
            tempo: hora_formatada,
            potencia: ultimaLeitura.potencia_W
        });

        // O filtro de segurança: Apaga o ponto mais antigo se passar de 30 amostras
        if (historico.length > 30) {
            historico.shift();
        }

        return NextResponse.json({ status: "sucesso" }, { status: 200 });

    } catch (error) {
        return NextResponse.json({ erro: "Falha ao processar dados" }, { status: 500 });
    }
}