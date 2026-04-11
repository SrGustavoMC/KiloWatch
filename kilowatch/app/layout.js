import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

// O Next.js carrega e otimiza essas fontes no momento do build. 
// Isso evita o famoso "FOUT" (aquele piscar horrível do texto mudando de fonte quando a página carrega).
// Num dashboard de tempo real, a última coisa que a gente quer é a interface tremendo.
const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Como o App Router do Next.js 14 separa muito bem o que é Servidor e Cliente, 
// a metadata sempre roda no lado do servidor (Server Component). 
// É isso que define a tag <head> do HTML original, o título da aba e o SEO da nossa PoC.
export const metadata = {
  title: "KiloWatch",
  description: "Monitoramento de Consumo Elétrico em Tempo Real",
};

// Esse é o esqueleto global da aplicação. Tudo o que for renderizado no page.js 
// (os cards e o nosso gráfico do Recharts) vai ser injetado dentro da prop { children }.
export default function RootLayout({ children }) {
  return (
    <html
      lang="pt-br"
      // O antialiased deixa a fonte mais suave e legível. 
      // O 'h-full' travado na tag html é uma configuração crucial da arquitetura...
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      {/* ...porque se não amarrarmos com 'min-h-full' e 'flex-col' aqui no body, 
          quando a janela do dashboard for redimensionada ou esticada, o fundo azul escuro 
          vai quebrar pela metade e deixar uma faixa branca vazia na parte de baixo. 
          É aquele clássico bug de CSS que a gente sempre descobre da pior forma. */}
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}