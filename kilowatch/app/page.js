"use client";

import { useState, useEffect } from "react";
// Importando as ferramentas visuais do gráfico
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

export default function Home() {
  const [data, setData] = useState({ 
      corrente_A: 0, 
      potencia_W: 0, 
      consumo_total_kwh: 0,
      historico: [] 
  });

  const fetchTelemetria = async () => {
    try {
      const response = await fetch("/api/telemetria");
      if (response.ok) {
        const result = await response.json();
        setData(result);
      }
    } catch (error) {
      console.error("Erro ao buscar dados:", error);
    }
  };

  useEffect(() => {
    fetchTelemetria(); 
    const interval = setInterval(fetchTelemetria, 2000);
    return () => clearInterval(interval);
  }, []);

  const TARIFA_KWH = 0.75; 

  return (
    <main className="p-8 bg-slate-900 min-h-screen text-white font-sans">
      <h1 className="text-3xl font-bold mb-8">⚡ KiloWatch Dashboard</h1>
      
      {/* Zona dos Cards Superiores */}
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
            R$ {(data.consumo_total_kwh * TARIFA_KWH).toFixed(6)}
          </p>
        </div>
      </div>

      {/* Zona do Gráfico Histórico */}
      <div className="bg-slate-800 p-6 rounded-lg shadow-lg border border-slate-700 w-full h-[400px]">
        <h2 className="text-gray-400 text-sm uppercase tracking-wide mb-4">Curva de Consumo (Potência vs Tempo)</h2>
        
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data.historico}>
            <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
            <XAxis 
                dataKey="tempo" 
                stroke="#94a3b8" 
                fontSize={12}
                tickMargin={10}
            />
            <YAxis 
                stroke="#94a3b8" 
                fontSize={12} 
                unit=" W"
            />
            <Tooltip 
                contentStyle={{ backgroundColor: '#1e293b', border: 'none', borderRadius: '8px' }}
                itemStyle={{ color: '#4ade80', fontWeight: 'bold' }}
            />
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

    </main>
  );
}