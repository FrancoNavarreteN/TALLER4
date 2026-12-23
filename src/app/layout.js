import { IBM_Plex_Mono } from "next/font/google";
import "./globals.css";

const ibmPlexMono = IBM_Plex_Mono({
  weight: ["400", "500", "600", "700"],
  variable: "--font-ibm-plex-mono",
  subsets: ["latin"],
});

export const metadata = {
  title: "Pomodoro Tracker",
  description: "",
  keywords: ["Next.js", "App Router", "JavaScript", "React", "Mockup"],
};

export default function RootLayout({ children }) {
  return (
    <html
      lang="es"
      data-theme="light"
      suppressHydrationWarning
      className={`${ibmPlexMono.variable} scroll-smooth h-full antialiased`}
    >
      <head>
        {/* Aplica el modo noche guardado antes de pintar, para que no parpadee en blanco */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(localStorage.getItem("pomodoro.theme")==="dark")document.documentElement.dataset.theme="dark"}catch{}`,
          }}
        />
      </head>
      <body className="min-h-full flex flex-col font-mono bg-white text-zinc-900">
        {children}
      </body>
    </html>
  );
}
