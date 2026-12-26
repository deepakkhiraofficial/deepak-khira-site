import "./globals.css";
import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";

import SiteChrome from "@/components/layout/SiteChrome";
import { CartProvider } from "@/components/cart/CartContext";
import { Toaster } from "react-hot-toast";
import WhatsAppButton from "@/components/sections/WhatsAppButton";

import "react-toastify/dist/ReactToastify.css";

// FONT
const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

// SITE CONFIG
const SITE_URL = "https://deepakkhiraenterprises.netlify.app";
const SITE_NAME = "Deepak Khira Enterprises";

const SITE_DESCRIPTION =
  "Deepak Khira Enterprises provides quality products, digital services, web development, branding, and business solutions for customers and businesses across India.";

// METADATA
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),

  title: {
    default: SITE_NAME,
    template: `%s | ${SITE_NAME}`,
  },

  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,

  keywords: [
    "Deepak Khira Enterprises",
    "Deepak Khira",
    "Deepak Khira Enterprises India",
    "Deepak Khira products",
    "online shopping India",
    "online products India",
    "e-commerce India",
    "digital services India",
    "web development India",
    "website development",
    "branding services",
    "business solutions India",
    "quality products India",
  ],

  authors: [
    {
      name: SITE_NAME,
      url: SITE_URL,
    },
  ],

  creator: SITE_NAME,
  publisher: SITE_NAME,

  verification: {
    google: "w82R7WzR0qzxSW09B13a2lToFEPFSOjkp7-U9SEIPMc",
  },

  alternates: {
    canonical: "/",
  },

  robots: {
    index: true,
    follow: true,

    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },

  icons: {
    icon: [
      {
        url: "/favicon.ico",
        type: "image/x-icon",
      },
      {
        url: "/logo.png",
        type: "image/png",
      },
    ],

    apple: [
      {
        url: "/logo.png",
        type: "image/png",
      },
    ],
  },

  manifest: "/manifest.webmanifest",

  openGraph: {
    type: "website",
    locale: "en_IN",
    url: SITE_URL,
    siteName: SITE_NAME,
    title: SITE_NAME,
    description: SITE_DESCRIPTION,

    images: [
      {
        url: `${SITE_URL}/business_logo.png`,
        width: 1200,
        height: 630,
        alt: SITE_NAME,
      },
    ],
  },

  twitter: {
    card: "summary_large_image",
    title: SITE_NAME,
    description: SITE_DESCRIPTION,
    images: [`${SITE_URL}/business_logo.png`],
  },

  category: "business",
};

// VIEWPORT
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,

  themeColor: [
    {
      media: "(prefers-color-scheme: light)",
      color: "#F8F7F3",
    },
    {
      media: "(prefers-color-scheme: dark)",
      color: "#0B0B0B",
    },
  ],
};

// ROOT LAYOUT
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en-IN" suppressHydrationWarning data-scroll-behavior="smooth">
      <body
        className={`${inter.className} min-h-screen w-full bg-white text-gray-900 antialiased dark:bg-[#0B0B0B] dark:text-white`}
      >
        <CartProvider>
          <SiteChrome>{children}</SiteChrome>

          <Toaster
            position="top-right"
            toastOptions={{
              duration: 4000,

              success: {
                style: {
                  background: "#0f172a",
                  color: "#ffffff",
                  border: "1px solid #1e293b",
                },
              },

              error: {
                style: {
                  background: "#0f172a",
                  color: "#ffffff",
                  border: "1px solid #334155",
                },
              },
            }}
          />
        </CartProvider>

        <WhatsAppButton />
      </body>
    </html>
  );
}
