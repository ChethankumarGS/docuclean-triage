import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "DocuClean & Triage",
  description: "Turn messy invoices and CSVs into validated JSON, with human review in the loop.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
