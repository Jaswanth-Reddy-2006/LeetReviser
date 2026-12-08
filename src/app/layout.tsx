import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "LeetReviser — Spaced Repetition & Revision Tracker for LeetCode",
  description:
    "Track solved LeetCode questions, customize spaced-repetition revision cycles, and store notes to your future self.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#1A1A1A] text-[#EFF1F6]">{children}</body>
    </html>
  );
}
