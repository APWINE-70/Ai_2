import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "NR Mart 2024 — Executive Sales & Data Quality Dashboard",
  description: "เว็บแดชบอร์ดวิเคราะห์ข้อมูลยอดขาย NR Mart ปี 2024 พร้อมระบบตรวจสอบคุณภาพข้อมูล 4 มิติ",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th">
      <body className="bg-slate-50 text-slate-900 antialiased">{children}</body>
    </html>
  );
}
