import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SEO / AEO / GEO Implementation Manager",
  description:
    "AI-powered SEO, AEO & GEO task management and live implementation verification for WordPress sites.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
