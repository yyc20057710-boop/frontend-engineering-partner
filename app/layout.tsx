import "./globals.css";
import type { Metadata } from "next";
import { Geist, Geist_Mono, Space_Grotesk } from "next/font/google";
import { ChakraRootProvider } from "@/components/chakra-root-provider";
import { NavigationLoadingOverlay } from "@/components/navigation-loading-overlay";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "前端工程搭档",
  description: "智能前端工程 / DevEx 对话助手：长期记忆与可配置模型 API",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${spaceGrotesk.variable} antialiased`}
      >
        <ChakraRootProvider>
          <NavigationLoadingOverlay />
          {children}
        </ChakraRootProvider>
      </body>
    </html>
  );
}
