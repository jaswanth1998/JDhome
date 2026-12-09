import { Suspense } from "react";
import NewEstimateContent from "./NewEstimateContent";

export const metadata = {
  title: "New Estimate | JD Home Admin",
  robots: "noindex, nofollow",
};

export default function NewEstimatePage() {
  // Suspense: the content reads ?lead= (useSearchParams) in a static export.
  return (
    <Suspense>
      <NewEstimateContent />
    </Suspense>
  );
}
