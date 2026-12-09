import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "ExamPaper Studio — Interactive PDF Exam Viewer with Gemma 4",
  description:
    "Upload any exam PDF, let Gemma 4 Vision detect questions and interactive answer boxes, answer directly on the page, get AI feedback, and export the completed PDF.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <meta name="color-scheme" content="light dark" />
      </head>
      <body className="min-h-full flex flex-col bg-[var(--surface-bg)] text-[var(--surface-fg)] font-sans">
        {children}
      </body>
    </html>
  );
}
