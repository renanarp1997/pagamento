import logo from "@/logo.png";
import type { Metadata } from "next";
import "@fontsource-variable/manrope";
import "./globals.css";

export const metadata: Metadata = {
  icons: { icon: logo.src },
  title: "One Blond",
  description: "Controle seus períodos de trabalho e pagamentos personalizados."
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <body className="font-sans">{children}</body>
    </html>
  );
}
