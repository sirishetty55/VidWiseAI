import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "VidWiseAI — AI YouTube Research & Learning Platform",
  description:
    "Ask transcript-grounded questions, generate summaries, interactive quizzes, flashcards, and smart notes from any YouTube video using RAG, FAISS, and Gemini.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark h-full antialiased">
      <body className="min-h-full bg-[#070b14] text-slate-100 selection:bg-indigo-500/30 selection:text-indigo-200">
        {children}
      </body>
    </html>
  );
}
