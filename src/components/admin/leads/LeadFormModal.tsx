"use client";

import { useState } from "react";
import { INQUIRY_SERVICES, type InquiryService } from "@/lib/inquiries/schema";
import {
  LEAD_ADDRESS_MAX_LENGTH,
  LEAD_NOTE_MAX_LENGTH,
  LEAD_SOURCES,
  NO_PHONE,
  NOT_SPECIFIED,
  createManualLead,
  updateLead,
  type Lead,
  type LeadSource,
} from "@/lib/db";
import { Modal } from "./Feedback";
import { toLocalInputValue } from "./leadDisplay";

const labelClass = "block text-xs font-medium text-[var(--text-muted)] mb-1";
const inputClass = "input !h-11 !py-0 text-sm";
const MESSAGE_MAX = 1500;

const phoneDigits = (v: string) => v.replace(/\D/g, "").length;
const validPhone = (v: string) => /^[+\d\s\-().]{7,30}$/.test(v) && phoneDigits(v) >= 7 && phoneDigits(v) <= 15;
const validEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) && v.length <= 120;

type FormState = {
  name: string;
  phone: string;
  email: string;
  service: InquiryService;
  source: LeadSource;
  city: string;
  address: string;
  message: string;
  receivedAt: string;
  firstNote: string;
  followUpOn: string;
};

function initialState(lead: Lead | undefined, now: number): FormState {
  return {
    name: lead?.name ?? "",
    phone: lead && lead.phone !== NO_PHONE ? lead.phone : "",
    email: lead?.email ?? "",
    service: (INQUIRY_SERVICES.find((s) => s.value === lead?.service)?.value ?? "garage-repair") as InquiryService,
    source: lead?.source ?? "phone-call",
    city: lead && lead.city !== NOT_SPECIFIED ? lead.city : "",
    address: lead?.address ?? "",
    message: lead?.message ?? "",
    receivedAt: toLocalInputValue(now),
    firstNote: "",
    followUpOn: "",
  };
}

/**
 * "Add lead" (a call, text or walk-in typed in by hand) and "Edit details" (contact
 * fields, service, city, address, message of any lead). Validation matches the Clients modal:
 * checked on save, first problem shown at the top.
 */
export function LeadFormModal({
  mode,
  lead,
  now,
  onClose,
  onSaved,
}: {
  mode: "add" | "edit";
  lead?: Lead;
  /** Page clock (ms) used for the "received" default. */
  now: number;
  onClose: () => void;
  onSaved: (lead: Lead | null) => void;
}) {
  const [form, setForm] = useState<FormState>(() => initialState(lead, now));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));

  function validate(): string | null {
    const name = form.name.trim();
    const phone = form.phone.trim();
    const email = form.email.trim();
    if (!name) return "Enter a name.";
    if (name.length > 80) return "Keep the name under 80 characters.";
    if (!phone && !email) return "Add a phone number or an email.";
    if (phone && !validPhone(phone)) return "That phone number does not look right.";
    if (email && !validEmail(email)) return "That email does not look right.";
    if (form.city.trim().length > 60) return "Keep the city under 60 characters.";
    if (form.address.trim().length > LEAD_ADDRESS_MAX_LENGTH) return "Keep the address under 200 characters.";
    if (form.message.trim().length > MESSAGE_MAX) return "Keep “What they need” under 1,500 characters.";
    if (mode === "add") {
      if (!form.receivedAt || Number.isNaN(new Date(form.receivedAt).getTime())) return "Enter when the lead came in.";
      if (form.firstNote.trim().length > LEAD_NOTE_MAX_LENGTH) return "Keep the note under 1,000 characters.";
    }
    return null;
  }

  async function handleSave() {
    const problem = validate();
    if (problem) return setError(problem);
    setSaving(true);
    setError(null);
    try {
      if (mode === "add") {
        const created = await createManualLead({
          name: form.name,
          phone: form.phone,
          email: form.email,
          service: form.service,
          source: form.source,
          city: form.city,
          address: form.address,
          message: form.message,
          receivedAt: new Date(form.receivedAt),
          firstNote: form.firstNote,
          followUpOn: form.followUpOn || null,
        });
        onSaved(created);
      } else if (lead) {
        await updateLead(lead.id, {
          name: form.name,
          phone: form.phone,
          email: form.email,
          service: form.service,
          city: form.city,
          address: form.address,
          message: form.message,
        });
        onSaved(null);
      }
    } catch (e) {
      setSaving(false);
      setError("Could not save: " + (e instanceof Error ? e.message : String(e)));
    }
  }

  return (
    <Modal
      title={mode === "add" ? "Add a lead" : "Edit details"}
      onClose={onClose}
      maxWidth="max-w-lg"
      footer={
        <>
          <button onClick={onClose} className="btn btn-outline btn-sm">
            Cancel
          </button>
          <button onClick={handleSave} disabled={saving} className="btn btn-primary btn-sm">
            {saving ? "Saving..." : mode === "add" ? "Save lead" : "Save"}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {error && (
          <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
            {error}
          </div>
        )}
        <div>
          <label htmlFor="lead-name" className={labelClass}>
            Name *
          </label>
          <input
            id="lead-name"
            type="text"
            className={inputClass}
            value={form.name}
            onChange={(e) => set("name", e.target.value)}
            autoComplete="off"
            autoFocus
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="lead-phone" className={labelClass}>
              Phone
            </label>
            <input
              id="lead-phone"
              type="tel"
              inputMode="tel"
              className={inputClass}
              value={form.phone}
              onChange={(e) => set("phone", e.target.value)}
              autoComplete="off"
            />
          </div>
          <div>
            <label htmlFor="lead-email" className={labelClass}>
              Email
            </label>
            <input
              id="lead-email"
              type="email"
              inputMode="email"
              className={inputClass}
              value={form.email}
              onChange={(e) => set("email", e.target.value)}
              autoComplete="off"
            />
          </div>
        </div>
        <p className="text-xs text-[var(--text-muted)] -mt-2">A phone number or an email is needed.</p>
        <div className={`grid grid-cols-1 gap-4 ${mode === "add" ? "sm:grid-cols-2" : ""}`}>
          <div>
            <label htmlFor="lead-service" className={labelClass}>
              Service
            </label>
            <select
              id="lead-service"
              className={inputClass}
              value={form.service}
              onChange={(e) => set("service", e.target.value as InquiryService)}
            >
              {INQUIRY_SERVICES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
          {mode === "add" && (
            <div>
              <label htmlFor="lead-source" className={labelClass}>
                How they reached you
              </label>
              <select
                id="lead-source"
                className={inputClass}
                value={form.source}
                onChange={(e) => set("source", e.target.value as LeadSource)}
              >
                {LEAD_SOURCES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
        <div>
          <label htmlFor="lead-city" className={labelClass}>
            City
          </label>
          <input
            id="lead-city"
            type="text"
            className={inputClass}
            placeholder="e.g. Oshawa"
            value={form.city}
            onChange={(e) => set("city", e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="lead-address" className={labelClass}>
            Address
          </label>
          <input
            id="lead-address"
            type="text"
            className={inputClass}
            placeholder="Street, city, postal code"
            maxLength={LEAD_ADDRESS_MAX_LENGTH}
            value={form.address}
            onChange={(e) => set("address", e.target.value)}
            autoComplete="off"
          />
          <p className="text-xs text-[var(--text-muted)] mt-1">Filled in automatically on invoices and estimates made from this lead.</p>
        </div>
        <div>
          <label htmlFor="lead-message" className={labelClass}>
            What they need
          </label>
          <textarea
            id="lead-message"
            className="input textarea text-sm !min-h-[88px]"
            rows={3}
            value={form.message}
            onChange={(e) => set("message", e.target.value)}
          />
        </div>
        {mode === "add" && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="lead-received" className={labelClass}>
                  Received
                </label>
                <input
                  id="lead-received"
                  type="datetime-local"
                  className={inputClass}
                  value={form.receivedAt}
                  onChange={(e) => set("receivedAt", e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="lead-followup" className={labelClass}>
                  Follow up on (optional)
                </label>
                <input
                  id="lead-followup"
                  type="date"
                  className={inputClass}
                  value={form.followUpOn}
                  onChange={(e) => set("followUpOn", e.target.value)}
                />
              </div>
            </div>
            <div>
              <label htmlFor="lead-note" className={labelClass}>
                First note (optional)
              </label>
              <textarea
                id="lead-note"
                className="input textarea text-sm !min-h-[72px]"
                rows={2}
                placeholder="e.g. Wants a call back after 5 PM"
                value={form.firstNote}
                onChange={(e) => set("firstNote", e.target.value)}
              />
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
