import "./globals.css";

export const metadata = {
  title: "小金库",
  description: "个人基金与股票投资记录工具"
};

export default function RootLayout({ children }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
