import { PRODUCT } from "@ping-world/config";
import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";
import { fontDisplay, fontBody, fontMono } from "@/lib/fonts";
import { AppProvider } from "@/context/AppContext";
import { AppModalProvider } from "@/components/ui/AppModalProvider";
import { ComposerProvider } from "@/lib/composer/useComposerStore";
import { NavigoProvider } from "@/lib/navigo";
import { NetworkStatusBar } from "@/components/layout/NetworkStatusBar";
import { ServiceWorkerManager } from "@/components/layout/ServiceWorkerManager";
import "./globals.css";
import { PageLayoutProvider } from "@/components/layout";
import { AppFileViewerProvider } from "@/components/shared/AppFileViewer";
import { CookieNotice } from "@/components/layout/CookieNotice";

const website = PRODUCT.website;
const logoPath = website.logoPath;

export const metadata: Metadata = {
  title: {
    default: PRODUCT.name,
    template: `%s | ${PRODUCT.name}`,
  },
  applicationName: PRODUCT.name,
  category: website.category,
  classification: website.classification,
  publisher: PRODUCT.name,
  creator: PRODUCT.developer.name,
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true },
  },
  authors: [
    { name: PRODUCT.name, url: PRODUCT.urls.web },
    { name: PRODUCT.developer.name, url: PRODUCT.developer.website },
  ],
  description: PRODUCT.description,
  metadataBase: new URL(PRODUCT.urls.web),
  openGraph: {
    type: "website",
    emails: PRODUCT.supportEmail,
    countryName: website.countryName,
    siteName: PRODUCT.name,
    title: `${PRODUCT.name} - ${PRODUCT.tagline}`,
    description: PRODUCT.description,
    url: PRODUCT.urls.web,
    images: [{ url: logoPath, alt: PRODUCT.name }],
  },
  twitter: {
    card: "summary_large_image",
    title: `${PRODUCT.name} - ${PRODUCT.tagline}`,
    description: PRODUCT.description,
    site: PRODUCT.social.x,
    images: [logoPath],
  },
  appleWebApp: {
    capable: true,
    startupImage: logoPath,
    statusBarStyle: "default",
    title: PRODUCT.shortName,
  },
  icons: { icon: logoPath, apple: logoPath },
  keywords: website.keywords,
  manifest: website.manifestPath,
};

export const viewport: Viewport = {
  themeColor: website.themeColor,
  colorScheme: "dark",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const organizationId = `${PRODUCT.urls.web}/#organization`;

  const appSchema = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": organizationId,
        name: PRODUCT.name,
        url: PRODUCT.urls.web,
        logo: new URL(logoPath, PRODUCT.urls.web).toString(),
        sameAs: Object.values(PRODUCT.social),
      },
      {
        "@type": "WebSite",
        "@id": `${PRODUCT.urls.web}/#website`,
        name: PRODUCT.name,
        url: PRODUCT.urls.web,
        inLanguage: website.locale,
        publisher: { "@id": organizationId },
      },
      {
        "@type": "WebApplication",
        "@id": `${PRODUCT.urls.web}/#webapplication`,
        name: PRODUCT.name,
        url: PRODUCT.urls.web,
        description: website.applicationDescription,
        applicationCategory: website.applicationCategory,
        operatingSystem: website.operatingSystem,
        browserRequirements: website.browserRequirements,
        creator: { "@id": organizationId },
      },
      {
        "@type": "SoftwareApplication",
        "@id": `${PRODUCT.urls.web}/#application`,
        name: PRODUCT.name,
        url: PRODUCT.urls.web,
        description: website.applicationDescription,
        applicationCategory: website.applicationCategory,
        operatingSystem: website.operatingSystem,
        browserRequirements: website.browserRequirements,
        creator: { "@id": organizationId },
      },
    ],
  };

  return (
    <html
      lang={website.locale}
      data-scroll-behavior="smooth"
      className={`${fontDisplay.variable} ${fontBody.variable} ${fontMono.variable}`}
    >
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(appSchema).replace(/</g, "\\u003c"),
          }}
        />
      </head>
      <body className="min-h-dvh flex flex-col antialiased font-body">
        <NetworkStatusBar />
        <ServiceWorkerManager />
        <CookieNotice />
        <AppProvider>
          <NavigoProvider>
            <PageLayoutProvider>
              <AppModalProvider>
                <ComposerProvider>
                  <AppFileViewerProvider>{children}</AppFileViewerProvider>
                </ComposerProvider>
              </AppModalProvider>
            </PageLayoutProvider>
          </NavigoProvider>
        </AppProvider>
        <Toaster
          position="bottom-right"
          toastOptions={{
            style: {
              background: "color-mix(in srgb, var(--pw-surface-elevated) 84%, transparent)",
              border: "1px solid var(--pw-border)",
              backdropFilter: "blur(12px)",
              color: "var(--pw-text)",
              fontFamily: "var(--font-body)",
              boxShadow: "0 1px 12px color-mix(in srgb, var(--pw-primary) 14%, transparent)",
              borderRadius: "18px",
            },
          }}
        />
      </body>
    </html>
  );
}
