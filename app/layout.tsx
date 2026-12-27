import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AuthProvider } from "@/lib/authContext";
import { ToastProvider } from "@/components/common/ToastProvider";

export const viewport: Viewport = {
  themeColor: "#075E54",
};

export const metadata: Metadata = {
  metadataBase: new URL("https://tripvahan.vercel.app"),
  title: "Tripvahan — Verified Group Travel & Yellow-Plate Cab Marketplace",
  description:
    "Post your outstation route once, compare binding quotes from verified commercial yellow-plate fleet partners, and book transparently with OTP trip sheets and zero surge pricing.",
  openGraph: {
    type: "website",
    siteName: "Tripvahan",
    title: "Tripvahan — Compare Binding Outstation Cab Quotes",
    description:
      "Verified yellow-plate sedans, SUVs, Tempo Travellers & coaches across India. Zero surge pricing, transparent partner rate cards & OTP trip sheets.",
    url: "https://tripvahan.vercel.app",
  },
  twitter: {
    card: "summary_large_image",
    title: "Tripvahan — Verified Group Travel & Cab Marketplace",
    description:
      "Compare binding quotes from verified commercial yellow-plate fleet partners across India.",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="h-full antialiased bg-[#f4f6fa]">
      <body className="min-h-full flex flex-col font-sans selection:bg-teal-100 selection:text-teal-900">
        <AuthProvider>
          <ToastProvider>{children}</ToastProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
