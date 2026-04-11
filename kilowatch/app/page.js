// O Next.js 14 usa Server Components por padrão. Como estamos usando hooks (useState/useEffect) e manipulando a DOM com uma biblioteca de graficos pesada, somos obrigados a dizer para o compilador que esse arquivo deve rodar no lado do cliente.
"use client";

import { useState, useEffect } from "react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

export default function Home() {
  // Estado que segura o payload bruto que vem da nossa API tipo REST. (Não é RESTful, mas é simples e direto para essa prova de conceito).
  const [data, setData] = useState({ 
      corrente_A: 0, 
      potencia_W: 0, 
      consumo_total_kwh: 0,
      historico: [] 
  });

  // Flag vital de arquitetura. O Recharts e vetorial (SVG) e tenta calcular a largura da tela. 
  // Se ele tentar fazer isso no servidor (onde a tela nao existe), o console explode com erro de "width -1".
  const [isMounted, setIsMounted] = useState(false);

  const fetchTelemetria = async () => {
    try {
      // O Next.js adora fazer cache estatico de tudo para ganhar performance. 
      // O { cache: 'no-store' } e a marretada que obriga a engine a ir buscar o dado real a cada segundo.
      // Sem isso, a dashboard ficaria congelada na primeira leitura.
      const response = await fetch("/api/telemetria", { cache: 'no-store' });
      if (response.ok) {
        const result = await response.json();
        setData(result);
      }
    } catch (error) {
      console.error("Erro na leitura da telemetria:", error);
    }
  };

  useEffect(() => {
    // Dizemos ao React: "Beleza, agora estamos seguros no navegador do usuario". 
    // Isso libera a renderizacao do grafico.
    setIsMounted(true); 
    fetchTelemetria(); 
    
    // Polling ativo a cada 2000ms. E o que da a ilusao de "tempo real" sem precisar abrir um WebSocket.
    const interval = setInterval(fetchTelemetria, 2000);
    
    // Cleanup basico para nao vazar memoria e criar loops infinitos se a tela for desmontada.
    return () => clearInterval(interval);
  }, []);

  // Valor chumbado para a prova de conceito. Em producao, isso viria de uma tabela do banco de dados baseada na concessionaria de energia local (ex: Enel).
  const TARIFA_KWH = 0.75; 

  return (
    <main className="p-8 bg-slate-900 min-h-screen text-white font-sans">
      <h1 className="text-3xl font-bold mb-8">⚡ KiloWatch Dashboard</h1>
      
      {/* Container dos Cards Financeiros e Eletricos */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        <div className="bg-slate-800 p-6 rounded-lg shadow-lg border border-slate-700">
          <h2 className="text-gray-400 text-xs uppercase tracking-wide">Corrente Atual</h2>
          <p className="text-4xl font-bold mt-2 text-blue-400">
            {Number(data.corrente_A).toFixed(2)} <span className="text-xl text-blue-700">A</span>
          </p>
        </div>
        
        <div className="bg-slate-800 p-6 rounded-lg shadow-lg border border-slate-700">
          <h2 className="text-gray-400 text-xs uppercase tracking-wide">Potência Real</h2>
          <p className="text-4xl font-bold mt-2 text-green-400">
            {data.potencia_W} <span className="text-xl text-green-700">W</span>
          </p>
        </div>
        
        <div className="bg-slate-800 p-6 rounded-lg shadow-lg border border-slate-700">
          <h2 className="text-gray-400 text-xs uppercase tracking-wide">Custo Estimado / Hora</h2>
          <p className="text-4xl font-bold text-yellow-400 mt-2">
            R$ {((data.potencia_W / 1000) * TARIFA_KWH).toFixed(2)}
          </p>
        </div>

        <div className="bg-slate-800 p-6 rounded-lg shadow-lg border-2 border-red-500 relative overflow-hidden">
          <div className="absolute top-0 right-0 bg-red-500 text-xs px-2 py-1 font-bold">TEMPO REAL</div>
          <h2 className="text-gray-400 text-xs uppercase tracking-wide">Fatura Acumulada</h2>
          <p className="text-4xl font-bold text-white mt-2">
            {/* Multiplicamos o total em kWh (calculado e guardado la no back-end) pela tarifa. 
                Uso 6 casas decimais para dar o feeling visual de medidor rodando */}
            R$ {(data.consumo_total_kwh * TARIFA_KWH).toFixed(6)}
          </p>
        </div>
      </div>

      {/* Container do Grafico de Curva de Carga */}
      <div className="bg-slate-800 p-6 rounded-lg shadow-lg border border-slate-700 w-full">
        <h2 className="text-gray-400 text-sm uppercase tracking-wide mb-6">Curva de Consumo (Potência vs Tempo)</h2>
        
        {/* Trava do SSR. Se nao estiver montado, mostra um fallback suave */}
        {isMounted ? (
            <div className="w-full h-[400px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart 
                    data={data.historico} 
                    margin={{ top: 10, right: 30, left: 0, bottom: 20 }}
                >
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
                    
                    {/* Eixo X (Tempo). O tickMargin e o height sao gambiarras calculadas 
                        para o motor do Recharts parar de esmagar o bottom e cortar o texto do relogio. */}
                    <XAxis 
                        dataKey="tempo" 
                        stroke="#94a3b8" 
                        fontSize={12} 
                        tickLine={false}
                        tickMargin={20}
                        height={60}
                    />
                    
                    {/* Eixo Y (Watts). A largura fixa (width=60) garante que o grafico nao empurre 
                        toda a janela para a direita quando pularmos de 0W para 6000W repentinamente. */}
                    <YAxis 
                        stroke="#94a3b8" 
                        fontSize={12} 
                        unit=" W" 
                        width={60} 
                        tickLine={false}
                        axisLine={false}
                    />
                    
                    <Tooltip 
                        contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #334155', borderRadius: '8px' }} 
                        itemStyle={{ color: '#4ade80', fontWeight: 'bold' }} 
                    />
                    
                    {/* A linha verde limao estilo terminal. A animacao foi desligada de proposito 
                        (isAnimationActive={false}) senao o grafico fica tremendo a cada novo tick de 2s. */}
                    <Line 
                        type="monotone" 
                        dataKey="potencia" 
                        name="Potência (W)" 
                        stroke="#4ade80" 
                        strokeWidth={3} 
                        dot={{ r: 4, fill: '#4ade80', strokeWidth: 0 }} 
                        activeDot={{ r: 8 }} 
                        isAnimationActive={false} 
                    />
                </LineChart>
              </ResponsiveContainer>
            </div>
        ) : (
            <div className="flex items-center justify-center w-full h-[400px] text-slate-500 font-medium">
                Carregando motor gráfico...
            </div>
        )}
      </div>
    </main>
  );
}