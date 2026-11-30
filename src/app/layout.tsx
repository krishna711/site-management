import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SEO / AEO / GEO Implementation Manager",
  description:
    "AI-powered SEO, AEO & GEO task management and live implementation verification for WordPress sites.",
};

const THEME_INIT_SCRIPT = `
(function () {
  try {
    var saved = localStorage.getItem("theme");
    if (saved === "dark" || (!saved && window.matchMedia("(prefers-color-scheme: dark)").matches)) {
      document.documentElement.classList.add("dark");
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen text-base antialiased">{children}</body>
    </html>
  );
}
