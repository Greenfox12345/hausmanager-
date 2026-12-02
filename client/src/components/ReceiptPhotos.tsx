import { useEffect, useMemo, useRef, useState } from "react";
import { Camera } from "lucide-react";
import { useTranslation } from "react-i18next";
import { PhotoLightbox } from "@/components/PhotoLightbox";

export type ReceiptPhoto = { url: string; filename: string };

/** JSON-Referenzen und ältere Fotoarrays lesen, ohne leere Werte anzuzeigen. */
export function normalizeReceiptPhotos(value: unknown): ReceiptPhoto[] {
  let photos = value;
  if (typeof photos === "string") {
    try {
      photos = JSON.parse(photos);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(photos)) return [];
  return photos.flatMap((photo: unknown) => {
    if (typeof photo === "string" && photo.trim()) return [{ url: photo, filename: "" }];
    if (!photo || typeof photo !== "object" || !("url" in photo) || typeof photo.url !== "string" || !photo.url.trim()) return [];
    return [{ url: photo.url, filename: "filename" in photo && typeof photo.filename === "string" ? photo.filename : "" }];
  });
}

export function ReceiptPhotos({ photos }: { photos?: unknown }) {
  const { t } = useTranslation(["balance", "common"]);
  const receipts = useMemo(() => normalizeReceiptPhotos(photos), [photos]);
  const [currentIndex, setCurrentIndex] = useState<number | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const isOpen = currentIndex !== null && !!receipts[currentIndex];
  const lightboxPhotos = receipts.map((photo, index) => ({
    url: photo.url,
    // Kurze übersetzte Beschriftungen verhindern Überläufe langer Dateinamen auf dem Handy.
    label: `${t("balance:receiptPhoto")} ${index + 1}`,
  }));

  useEffect(() => {
    if (!isOpen) return;
    dialogRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
    return () => triggerRef.current?.focus();
  }, [isOpen]);

  if (receipts.length === 0) return null;

  return (
    <div className="mt-3 min-w-0 space-y-2">
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{t("balance:receiptPhotos")} ({receipts.length})</span>
      </p>
      <div className="flex flex-wrap gap-2">
        {receipts.map((photo, index) => {
          const label = `${t("balance:receiptPhoto")} ${index + 1}`;
          return (
            <button
              key={`${photo.url}-${index}`}
              type="button"
              aria-label={label}
              aria-haspopup="dialog"
              title={photo.filename ? `${label} · ${photo.filename}` : label}
              className="h-16 w-16 max-w-full shrink-0 overflow-hidden rounded-md border hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              onClick={(event) => {
                triggerRef.current = event.currentTarget;
                setCurrentIndex(index);
              }}
            >
              <img src={photo.url} alt={label} loading="lazy" className="h-full w-full object-cover" />
            </button>
          );
        })}
      </div>
      {isOpen && currentIndex !== null && (
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-label={t("balance:receiptPhotos")}
          className="fixed inset-0 z-[9999]"
          onKeyDown={(event) => {
            if (event.key !== "Tab") return;
            const buttons = Array.from(dialogRef.current?.querySelectorAll<HTMLButtonElement>("button") ?? []);
            const first = buttons[0];
            const last = buttons[buttons.length - 1];
            if (event.shiftKey && document.activeElement === first) {
              event.preventDefault();
              last?.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
              event.preventDefault();
              first?.focus();
            }
          }}
        >
          <PhotoLightbox
            photos={lightboxPhotos}
            currentIndex={currentIndex}
            onClose={() => setCurrentIndex(null)}
            onNext={receipts.length > 1 ? () => setCurrentIndex((index) => ((index ?? 0) + 1) % receipts.length) : undefined}
            onPrev={receipts.length > 1 ? () => setCurrentIndex((index) => ((index ?? 0) - 1 + receipts.length) % receipts.length) : undefined}
          />
        </div>
      )}
    </div>
  );
}
