import type { Metadata } from "next";
import {
  Header,
  Footer,
  MobileCallButton,
  MotionProvider,
} from "@/components/layout";
import { FloatingQuoteButton, InquiryProvider } from "@/components/inquiry";
import { AdTracking, MetaPixel } from "@/components/analytics";
import { JsonLd } from "@/components/seo";
import { buildSiteGraph } from "@/lib/jsonld";

/**
 * Indexing rules for the public pages only. They are not in the root layout because the
 * 404 page uses that layout too: Next.js already marks it noindex, and a second
 * "index, follow" tag there would contradict it.
 */
export const metadata: Metadata = {
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
};

export default function PublicLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <MotionProvider>
      <InquiryProvider>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[100] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-navy-800 focus:shadow-lg"
        >
          Skip to main content
        </a>
        <div className="has-mobile-cta">
          <Header />
          <main id="main">{children}</main>
          <Footer />
        </div>
        <MobileCallButton />
        <FloatingQuoteButton />
        <JsonLd data={buildSiteGraph()} />
        <MetaPixel />
        <AdTracking />
      </InquiryProvider>
    </MotionProvider>
  );
}
