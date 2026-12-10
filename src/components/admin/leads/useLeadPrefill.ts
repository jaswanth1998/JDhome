"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ensureLeadRef, getClient, getLead, updateLead } from "@/lib/db";
import { hasPhone } from "./leadDisplay";

/** What a new invoice or estimate opened from a lead (`?lead=<id>`) starts with. */
export type LeadPrefill = {
  leadId: string;
  leadRef: string;
  /** The lead's linked client, if it has one. */
  clientId: string | null;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  clientAddress: string;
};

export type LeadPrefillState =
  | { status: "none" }
  | { status: "loading" }
  | { status: "ready"; prefill: LeadPrefill }
  | { status: "error"; message: string };

/**
 * Reads `?lead=` and loads that lead's code and contact (from its client when
 * it is linked to one, otherwise from the lead). Without `?lead=` it returns
 * `none` and the page works exactly as before. Needs a Suspense boundary.
 */
export function useLeadPrefill(): LeadPrefillState {
  const leadId = useSearchParams().get("lead");
  const [state, setState] = useState<LeadPrefillState>(leadId ? { status: "loading" } : { status: "none" });

  useEffect(() => {
    if (!leadId) return;
    let cancelled = false;
    (async () => {
      try {
        const lead = await getLead(leadId);
        if (!lead) throw new Error("This lead could not be found. It may have been deleted.");
        const leadRef = lead.leadRef || (await ensureLeadRef(lead.id));
        const client = lead.clientId ? await getClient(lead.clientId) : null;
        const prefill: LeadPrefill = client
          ? {
              leadId: lead.id,
              leadRef,
              clientId: client.id,
              clientName: client.name ?? "",
              clientEmail: client.email ?? "",
              clientPhone: client.phone ?? "",
              // The client's saved address wins; the lead's address fills a blank one.
              clientAddress: client.address || lead.address || "",
            }
          : {
              leadId: lead.id,
              leadRef,
              clientId: null,
              clientName: lead.name,
              clientEmail: lead.email,
              clientPhone: hasPhone(lead) ? lead.phone : "",
              clientAddress: lead.address ?? "",
            };
        if (!cancelled) setState({ status: "ready", prefill });
      } catch (e) {
        if (!cancelled) setState({ status: "error", message: e instanceof Error ? e.message : String(e) });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [leadId]);

  return state;
}

/**
 * After saving an invoice or estimate from a lead that had no client yet, link
 * the client that was just created, so the next document reuses it. Best effort.
 */
export async function linkLeadClient(prefill: LeadPrefill | null, clientId: string | null | undefined) {
  if (!prefill || prefill.clientId || !clientId) return;
  try {
    await updateLead(prefill.leadId, { clientId });
  } catch {
    /* the invoice or estimate is saved either way */
  }
}
