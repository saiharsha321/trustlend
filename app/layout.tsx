import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TrustLend — Smart Lending",
  description: "Follow a clearer, explainable smart-lending journey for MSME borrowers and lenders.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
