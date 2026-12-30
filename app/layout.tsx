import type { Metadata } from "next";
import type { ReactNode } from "react";

const themeScript = `(function () {
  try {
    var stored = localStorage.getItem('sci-plot-theme');
    var theme = stored === 'light' || stored === 'dark' ? stored : 'dark';
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.style.colorScheme = theme;
  } catch (error) {
    document.documentElement.setAttribute('data-theme', 'dark');
  }
})();`;

export const metadata: Metadata = {
  title: "薛海腾绘图室",
  description: "薛海腾绘图室：面向学术论文与工程评价的在线科研绘图工作台，支持 E-CRITIC-TOPSIS 实时评价、出版级导出与 Python 复现。",
  icons: { icon: "/favicon.svg" },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
