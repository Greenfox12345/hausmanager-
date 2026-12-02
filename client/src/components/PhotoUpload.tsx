import { useState, useEffect, useId, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { X, Upload, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { Progress } from "@/components/ui/progress";
import imageCompression from "browser-image-compression";

type Photo = { url: string; filename: string };

interface PhotoUploadProps {
  photos: Photo[];
  onPhotosChange: (photos: Photo[]) => void;
  maxPhotos?: number;
  onUploadingChange?: (uploading: boolean) => void;
  acceptedFileTypes?: string;
  fileTypeLabel?: string;
  disabled?: boolean;
}

export function PhotoUpload({
  photos,
  onPhotosChange,
  maxPhotos = 5,
  onUploadingChange,
  acceptedFileTypes = "image/*",
  fileTypeLabel,
  disabled = false,
}: PhotoUploadProps) {
  const { t } = useTranslation();
  const resolvedLabel = fileTypeLabel ?? t("common:labels.photo");
  const uploadId = useId();
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [currentFileName, setCurrentFileName] = useState("");
  const uploadMutation = trpc.upload.uploadPhoto.useMutation();
  const uploadingRef = useRef(false);
  const mountedRef = useRef(false);
  const generationRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const photosRef = useRef(photos);
  const propsRef = useRef({ onPhotosChange, onUploadingChange, disabled });
  photosRef.current = photos;
  propsRef.current = { onPhotosChange, onUploadingChange, disabled };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      generationRef.current += 1;
      abortRef.current?.abort();
      abortRef.current = null;
      if (uploadingRef.current) {
        uploadingRef.current = false;
        propsRef.current.onUploadingChange?.(false);
      }
    };
  }, []);

  const handleFileSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const files = Array.from(input.files ?? []);
    // Auch bei Validierungsfehlern zurücksetzen, damit dieselbe Datei erneut auswählbar ist.
    input.value = "";
    if (
      !mountedRef.current ||
      propsRef.current.disabled ||
      uploadingRef.current ||
      files.length === 0
    ) {
      return;
    }
    if (photosRef.current.length + files.length > maxPhotos) {
      toast.error(t("common:upload.maxFilesError", { max: maxPhotos, label: resolvedLabel }));
      return;
    }

    // React-State allein verhindert keine zwei Datei-Ereignisse im selben Renderdurchlauf.
    uploadingRef.current = true;
    const generation = ++generationRef.current;
    const controller = new AbortController();
    abortRef.current = controller;
    const isCurrent = () =>
      mountedRef.current &&
      generationRef.current === generation &&
      !controller.signal.aborted;
    setUploading(true);
    propsRef.current.onUploadingChange?.(true);
    setUploadProgress(0);

    try {
      for (let index = 0; index < files.length; index++) {
        if (!isCurrent()) return;
        const file = files[index];
        setCurrentFileName(file.name);
        setUploadProgress(Math.round((index / files.length) * 100));
        const isPDF = acceptedFileTypes === ".pdf";
        if (isPDF && file.type !== "application/pdf") {
          toast.error(t("common:upload.notAPdf", { name: file.name }));
          continue;
        }
        if (!isPDF && !file.type.startsWith("image/")) {
          toast.error(t("common:upload.notAnImage", { name: file.name }));
          continue;
        }

        let compressedFile: File = file;
        if (!isPDF) {
          try {
            compressedFile = await imageCompression(file, {
              maxSizeMB: 1,
              maxWidthOrHeight: 1920,
              useWebWorker: true,
              fileType: file.type,
              signal: controller.signal,
            });
          } catch (error) {
            if (!isCurrent()) return;
            console.error("Fehler bei der Bildkomprimierung:", error);
            toast.error(t("common:upload.compressionError", { name: file.name }));
            continue;
          }
        }
        if (!isCurrent()) return;
        const maxSize = isPDF ? 10 * 1024 * 1024 : 5 * 1024 * 1024;
        if (compressedFile.size > maxSize) {
          toast.error(t("common:upload.fileTooLarge", { name: file.name, max: isPDF ? "10MB" : "5MB" }));
          continue;
        }

        try {
          const base64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            const cleanup = () => controller.signal.removeEventListener("abort", abort);
            const abort = () => {
              reader.abort();
              cleanup();
              reject(new Error("Upload abgebrochen"));
            };
            reader.onload = () => {
              cleanup();
              resolve(reader.result as string);
            };
            reader.onerror = () => {
              cleanup();
              reject(reader.error);
            };
            controller.signal.addEventListener("abort", abort, { once: true });
            if (controller.signal.aborted) abort();
            else reader.readAsDataURL(compressedFile);
          });
          if (!isCurrent()) return;
          const { url, filename } = await uploadMutation.mutateAsync({
            photo: base64,
            filename: file.name,
          });
          // Eine Serveranfrage kann nach dem Unmount enden. Das Ergebnis niemals
          // in einen neu geöffneten Dialog übernehmen; den aktuellen Fotostand ergänzen.
          if (!isCurrent()) return;
          const updatedPhotos = [...photosRef.current, { url, filename }];
          photosRef.current = updatedPhotos;
          propsRef.current.onPhotosChange(updatedPhotos);
        } catch (error) {
          if (!isCurrent()) return;
          console.error("Fehler beim Upload:", error);
          toast.error(t("common:upload.uploadError", { label: resolvedLabel }));
          // Frühere Erfolge sind bereits gespeichert; mit den übrigen Dateien fortfahren.
        }
        if (isCurrent()) {
          setUploadProgress(Math.round(((index + 1) / files.length) * 100));
        }
      }
    } finally {
      // Das Aufräumen eines alten Vorgangs darf keinen neueren Upload zurücksetzen.
      if (isCurrent()) {
        uploadingRef.current = false;
        abortRef.current = null;
        setUploading(false);
        setUploadProgress(0);
        setCurrentFileName("");
        propsRef.current.onUploadingChange?.(false);
      }
    }
  };

  const removePhoto = (index: number) => {
    if (propsRef.current.disabled || uploadingRef.current) return;
    const updatedPhotos = photosRef.current.filter((_, current) => current !== index);
    photosRef.current = updatedPhotos;
    propsRef.current.onPhotosChange(updatedPhotos);
  };

  return (
    <div className="space-y-3" aria-busy={uploading}>
      <div className="flex items-center gap-2">
        <Input
          ref={inputRef}
          type="file"
          accept={acceptedFileTypes}
          multiple
          onChange={handleFileSelect}
          disabled={disabled || uploading || photos.length >= maxPhotos}
          className="hidden"
          id={uploadId}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => inputRef.current?.click()}
          disabled={disabled || uploading || photos.length >= maxPhotos}
          className="w-full"
        >
          {uploading ? (
            <>
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              {t("common:upload.uploading")}
            </>
          ) : (
            <>
              <Upload className="h-4 w-4 mr-2" />
              {t("common:upload.addFiles", { label: resolvedLabel, current: photos.length, max: maxPhotos })}
            </>
          )}
        </Button>
      </div>

      {uploading && (
        <div className="space-y-2 p-3 bg-muted/50 rounded-lg border" role="status">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span className="truncate">{currentFileName}</span>
          </div>
          <Progress value={uploadProgress} className="h-2" />
          <p className="text-xs text-muted-foreground text-right">{uploadProgress}%</p>
        </div>
      )}

      {photos.length > 0 && (
        <div className="grid grid-cols-3 gap-3">
          {photos.map((photo, index) => (
            <div key={`${photo.url}-${index}`} className="relative group aspect-square">
              {acceptedFileTypes === ".pdf" ? (
                <div className="w-full h-full flex items-center justify-center bg-muted rounded-lg border border-border">
                  <svg className="h-12 w-12 text-red-600" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M14,2H6A2,2 0 0,0 4,4V20A2,2 0 0,0 6,22H18A2,2 0 0,0 20,20V8L14,2M18.5,9L13,3.5L13,9H18.5Z" />
                  </svg>
                </div>
              ) : (
                <img src={photo.url} alt={photo.filename} className="w-full h-full object-cover rounded-lg border border-border" />
              )}
              <button
                type="button"
                onClick={() => removePhoto(index)}
                disabled={disabled || uploading}
                className="absolute top-1 right-1 bg-destructive text-destructive-foreground rounded-full p-2 shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
                title={t("common:upload.removeFile", { label: resolvedLabel })}
                aria-label={`${t("common:upload.removeFile", { label: resolvedLabel })}: ${photo.filename}`}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
              <div className="absolute bottom-0 left-0 right-0 bg-black/50 text-white text-xs py-1 px-2 rounded-b-lg truncate">
                {photo.filename}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
