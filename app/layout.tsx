
import "./globals.css";
import Script from "next/script";

export const metadata = {
  title: "EduTrack - Student Information System",
  description: "Lab 4-6 Project",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <Script id="canonicalize-localhost" strategy="beforeInteractive">
          {`if (window.location.hostname === "localhost") { const target = new URL(window.location.href); target.hostname = "127.0.0.1"; window.location.replace(target.href); }`}
        </Script>
      </head>
      <body>{children}</body>
    </html>
  );
}
