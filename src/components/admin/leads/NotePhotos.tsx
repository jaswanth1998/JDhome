"use client";

/**
 * Photos on lead notes (owner request 2026-12-15). The free Firebase plan has no
 * Cloud Storage, so each photo is shrunk here to a JPEG data URL small enough for
 * one Firestore doc (`leadImages/{id}`, see `addLeadNote` in src/lib/db/leads.ts).
 */
import { useEffect, useState } from "react";
import { ImageOff, Loader2, X } from "lucide-react";
import { getLeadImage } from "@/lib/db";

const MAX_SIDE = 1600;
/** Aim well below the hard cap so a batch of photos stays comfortably small. */
const TARGET_CHARS = 600_000;

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`Could not open "${file.name}". Try a JPEG or PNG photo.`));
    };
    img.src = url;
  });
}

/** Resize a picked photo and return it as a JPEG data URL that fits in one Firestore doc. */
export async function shrinkPhoto(file: File): Promise<string> {
  if (!file.type.startsWith("image/") && file.type !== "") throw new Error(`"${file.name}" is not a photo.`);
  const img = await loadImage(file);
  let side = MAX_SIDE;
  for (let attempt = 0; attempt < 6; attempt++) {
    const scale = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("This browser cannot prepare photos.");
    ctx.fillStyle = "#fff"; // transparent PNGs get a white background in JPEG
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    for (const quality of [0.82, 0.7, 0.6]) {
      const data = canvas.toDataURL("image/jpeg", quality);
      if (data.length <= TARGET_CHARS) return data;
    }
    side = Math.round(side * 0.75);
  }
  throw new Error(`"${file.name}" is too large to attach.`);
}

/** Full-size view of one photo. Escape or a tap outside closes it. */
export function PhotoViewer({ src, onClose }: { src: string; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Photo">
      <div className="absolute inset-0 bg-black/80" onClick={onClose} />
      {/* eslint-disable-next-line @next/next/no-img-element -- data URL, nothing to optimise */}
      <img src={src} alt="Note photo" className="relative max-w-full max-h-[90dvh] object-contain rounded-lg shadow-xl" />
      <button
        onClick={onClose}
        aria-label="Close photo"
        className="absolute top-3 right-3 p-2 rounded-full bg-white/90 text-[var(--text-primary)] hover:bg-white"
      >
        <X className="w-5 h-5" />
      </button>
    </div>
  );
}

/** Thumbnails for the photos saved with one note; tap one to see it full size. */
export function NotePhotos({ ids }: { ids: string[] }) {
  const [srcs, setSrcs] = useState<Record<string, string | null>>({});
  const [open, setOpen] = useState<string | null>(null);
  const key = ids.join(",");

  useEffect(() => {
    let cancelled = false;
    for (const id of key.split(",").filter(Boolean)) {
      getLeadImage(id)
        .then((data) => !cancelled && setSrcs((s) => ({ ...s, [id]: data })))
        .catch(() => !cancelled && setSrcs((s) => ({ ...s, [id]: null })));
    }
    return () => {
      cancelled = true;
    };
  }, [key]);

  return (
    <>
      <div className="flex flex-wrap gap-2 mt-2">
        {ids.map((id) => {
          const src = srcs[id];
          const box = "w-20 h-20 rounded-md border border-[var(--border-light)] flex items-center justify-center bg-[var(--neutral-light-gray)]";
          if (src === undefined) {
            return (
              <div key={id} className={box} aria-label="Loading photo">
                <Loader2 className="w-4 h-4 animate-spin text-[var(--text-muted)]" />
              </div>
            );
          }
          if (src === null) {
            return (
              <div key={id} className={box} title="Photo could not be loaded">
                <ImageOff className="w-4 h-4 text-[var(--text-muted)]" />
              </div>
            );
          }
          return (
            <button key={id} type="button" onClick={() => setOpen(src)} aria-label="Open photo" className="w-20 h-20 rounded-md overflow-hidden border border-[var(--border-light)]">
              {/* eslint-disable-next-line @next/next/no-img-element -- data URL, nothing to optimise */}
              <img src={src} alt="Note photo" className="w-full h-full object-cover" />
            </button>
          );
        })}
      </div>
      {open && <PhotoViewer src={open} onClose={() => setOpen(null)} />}
    </>
  );
}
