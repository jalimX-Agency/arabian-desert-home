import { Navigation } from "@/components/arabian/Navigation";
import { Footer } from "@/components/arabian/Footer";
import { ReveillonContent } from "@/components/reveillon/ReveillonContent";
import { getPageReveillonOffer } from "@/lib/reveillon-offer";
import { reveillonJsonLd, reveillonMetadata } from "@/lib/seo/reveillon-seo";

// Seats and tents left are refreshed in the browser; the cached page only seeds them.
export const revalidate = 86400;

export async function generateMetadata() {
  return reveillonMetadata("fr", await getPageReveillonOffer());
}

export default async function ReveillonPage() {
  const offer = await getPageReveillonOffer();
  return (
    <div className="min-h-screen flex flex-col">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: reveillonJsonLd("fr", offer) }} />
      <Navigation />
      <main className="flex-1">
        <ReveillonContent lang="fr" initialOffer={offer} />
      </main>
      <Footer />
    </div>
  );
}
