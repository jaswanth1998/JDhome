"use client";

import { Suspense } from "react";
import { Loader2 } from "lucide-react";
import LeadDetailContent from "./LeadDetailContent";

function LoadingFallback() {
  return (
    <div className="flex items-center justify-center py-20">
      <Loader2 className="w-8 h-8 text-[var(--accent-teal)] animate-spin" />
    </div>
  );
}

export default function LeadViewPage() {
  return (
    <Suspense fallback={<LoadingFallback />}>
      <LeadDetailContent />
    </Suspense>
  );
}
