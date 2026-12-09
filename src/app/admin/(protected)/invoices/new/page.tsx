import { Suspense } from "react";
import NewInvoiceContent from "./NewInvoiceContent";

export const metadata = {
  title: "New Invoice | JD Home Admin",
  robots: "noindex, nofollow",
};

export default function NewInvoicePage() {
  // Suspense: the content reads ?lead= (useSearchParams) in a static export.
  return (
    <Suspense>
      <NewInvoiceContent />
    </Suspense>
  );
}
