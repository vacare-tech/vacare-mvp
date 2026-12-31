import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import BannerCadastroIncompleto from "@/components/BannerCadastroIncompleto";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata = {
  title: {
    default: "Vacare | Viagens e Excursões Coletivas",
    template: "%s | Vacare",
  },
  description: "Encontre sua próxima jornada coletiva com excursões verificadas e pagamento seguro.",
};

export default function RootLayout({ children }) {
  return (
    <html
      lang="pt-BR"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <BannerCadastroIncompleto />
        {children}
      </body>
    </html>
  );
}
