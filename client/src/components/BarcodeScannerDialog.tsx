import { useBetaAccess } from "@/hooks/useBetaAccess";
import { BrowserMultiFormatReader } from "@zxing/browser";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Camera, CheckCircle2, ClipboardCheck, Keyboard, ScanBarcode } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type BarcodeScanResult = { label?: string };
type BarcodeScannerDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDetected: (code: string, options?: { continuous: boolean }) => BarcodeScanResult | void | Promise<BarcodeScanResult | void>;
};

/**
 * Supports phone-camera decoding as well as scanner devices that write the scanned
 * code into a focused input field and finish it with Enter.
 */
export function BarcodeScannerDialog({ open, onOpenChange, onDetected }: BarcodeScannerDialogProps) {
  const beta = useBetaAccess();
  const epoch = useRef({ open, generation: beta.generation, value: 0 });
  if (epoch.current.open !== open || epoch.current.generation !== beta.generation) epoch.current = { open, generation: beta.generation, value: epoch.current.value + 1 };
  const live = useRef({ beta, open, onDetected, onOpenChange });
  live.current = { beta, open, onDetected, onOpenChange };
  const timers = useRef(new Set<number>());
  const mounted = useRef(true);
  const current = (snapshot: typeof beta & { scannerEpoch: number }) => snapshot.scannerEpoch === epoch.current.value && mounted.current && live.current.open && live.current.beta.isCurrent(snapshot);
  const delay = (work: () => void, ms: number) => { const id = window.setTimeout(() => { timers.current.delete(id); work(); }, ms); timers.current.add(id); };
  const { t } = useTranslation("inventory");
  const videoRef = useRef<HTMLVideoElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const [mode, setMode] = useState<"scanner" | "camera">("scanner");
  const [manualCode, setManualCode] = useState("");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [scanSuccess, setScanSuccess] = useState<string | null>(null);
  const [continuousMode, setContinuousMode] = useState(false);
  const [scanHistory, setScanHistory] = useState<Array<{ code: string; label?: string }>>([]);
  const detectionHandledRef = useRef(false);
  const recentlyScannedRef = useRef(new Map<string, number>());

  const getAudioContext = () => {
    const BrowserAudioContext = window.AudioContext ?? (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!BrowserAudioContext) return null;
    if (!audioContextRef.current || audioContextRef.current.state === "closed") {
      audioContextRef.current = new BrowserAudioContext();
    }
    return audioContextRef.current;
  };

  const prepareCameraFeedback = () => {
    try {
      const audioContext = getAudioContext();
      if (audioContext?.state === "suspended") void audioContext.resume().catch(() => undefined);
    } catch {
      // Audio output is optional; the visual confirmation remains available.
    }
  };

  const provideCameraSuccessFeedback = () => {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      try { navigator.vibrate?.([40, 35, 90]); } catch { /* optional hardware feedback */ }
    }

    try {
      const audioContext = getAudioContext();
      if (!audioContext) return;
      if (audioContext.state === "suspended") void audioContext.resume().catch(() => undefined);
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      const now = audioContext.currentTime;
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(660, now);
      oscillator.frequency.setValueAtTime(880, now + 0.1);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.09, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
      oscillator.connect(gain);
      gain.connect(audioContext.destination);
      oscillator.start(now);
      oscillator.stop(now + 0.25);
    } catch {
      // Browsers may block audio output until explicitly enabled; visual feedback remains available.
    }
  };

  const addToScanHistory = (code: string, label?: string) => {
    setScanHistory((history) => [{ code, label }, ...history.filter((entry) => entry.code !== code)].slice(0, 6));
  };

  const submitCode = async (rawCode: string, source: "camera" | "scanner" = "scanner") => {
    const snapshot = { ...beta, scannerEpoch: epoch.current.value };
    if (!current(snapshot)) return;
    const code = rawCode.trim().replace(/\s+/g, "");
    if (!code) return;
    setManualCode("");
    const continuous = source === "camera" && continuousMode;
    const detect = async () => {
      if (!current(snapshot)) return;
      try {
        const result = await live.current.onDetected(code, { continuous });
        if (!current(snapshot)) return;
        if (continuous) addToScanHistory(code, result?.label);
        else live.current.onOpenChange(false);
      } catch (error) {
        if (current(snapshot)) setCameraError(error instanceof Error ? error.message : t("warehouse.scanError"));
      } finally {
        if (current(snapshot)) delay(() => { if (current(snapshot)) { setScanSuccess(null); detectionHandledRef.current = false; } }, 500);
      }
    };
    if (source === "camera") {
      setScanSuccess(code); provideCameraSuccessFeedback();
      if (!continuous) { delay(() => void detect(), 650); return; }
    }
    await detect();
  };
  const submitLive = useRef(submitCode); submitLive.current = submitCode;

  useEffect(() => {
    if (!beta.enabled || !open || mode !== "scanner") return;
    const timer = window.setTimeout(() => inputRef.current?.focus(), 100);
    return () => window.clearTimeout(timer);
  }, [mode, open, beta.enabled, beta.generation]);

  useEffect(() => {
    if (open && beta.enabled) return;
    timers.current.forEach(id => window.clearTimeout(id)); timers.current.clear();
    detectionHandledRef.current = false;
    setManualCode(""); setCameraError(null);
    setScanSuccess(null);
    setScanHistory([]);
    recentlyScannedRef.current.clear();
  }, [open, beta.enabled, beta.generation]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      timers.current.forEach(id => window.clearTimeout(id)); timers.current.clear();
      void audioContextRef.current?.close();
      audioContextRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!beta.enabled || !open || mode !== "camera" || !videoRef.current) return;
    const snapshot = { ...beta, scannerEpoch: epoch.current.value };
    let disposed = false;
    let controls: { stop: () => void } | undefined;
    const reader = new BrowserMultiFormatReader();
    detectionHandledRef.current = false;
    setCameraError(null);

    reader
      .decodeFromConstraints(
        { video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } } },
        videoRef.current,
        (result, error, activeControls) => {
          controls = activeControls;
          if (disposed || !current(snapshot)) { activeControls.stop(); return; }
          if (!result || detectionHandledRef.current) return;
          const code = result.getText().trim().replace(/\s+/g, "");
          if (!code) return;
          if (continuousMode) {
            const previousScan = recentlyScannedRef.current.get(code) ?? 0;
            if (Date.now() - previousScan < 1500) return;
            recentlyScannedRef.current.set(code, Date.now());
          }
          detectionHandledRef.current = true;
          if (!continuousMode) activeControls.stop();
          void submitLive.current(code, "camera");
          if (error && error.name !== "NotFoundException") setCameraError(error.message);
        }
      )
      .then(activeControls => { controls = activeControls; if (disposed || !current(snapshot)) activeControls.stop(); })
      .catch((error: Error) => {
        if (!disposed && current(snapshot)) setCameraError(error.message || t("warehouse.cameraError", "Die Kamera konnte nicht gestartet werden."));
      });

    return () => {
      disposed = true;
      controls?.stop();
      const stream = videoRef.current?.srcObject as MediaStream | null;
      stream?.getTracks?.().forEach(track => track.stop());
    };
  }, [continuousMode, mode, open, beta.enabled, beta.generation, beta.userId, beta.householdId, t]);

  if (!beta.enabled) return null;
  return (
    <Dialog open={open && beta.enabled} onOpenChange={(nextOpen) => {
      if (!nextOpen) setScanSuccess(null);
      onOpenChange(nextOpen);
    }}>
      <DialogContent className="relative sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("warehouse.scanTitle", "Barcode erfassen")}</DialogTitle>
          <DialogDescription>{t("warehouse.scanDescription", "Erfasse einen Produkt- oder Lagercode, um den zugehörigen Artikel zu öffnen.")}</DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-2">
          <Button type="button" variant={mode === "scanner" ? "default" : "outline"} onClick={() => setMode("scanner")}>
            <Keyboard className="mr-2 h-4 w-4" />
            {t("warehouse.externalScanner", "Scanner")}
          </Button>
          <Button type="button" variant={mode === "camera" ? "default" : "outline"} onClick={() => { prepareCameraFeedback(); setMode("camera"); }}>
            <Camera className="mr-2 h-4 w-4" />
            {t("warehouse.camera", "Kamera")}
          </Button>
        </div>

        {mode === "camera" && (
          <div className="flex items-start gap-3 rounded-lg border border-dashed bg-muted/30 p-3">
            <Checkbox id="continuous-inventory-scan" checked={continuousMode} onCheckedChange={(checked) => {
              setContinuousMode(checked === true);
              detectionHandledRef.current = false;
              recentlyScannedRef.current.clear();
            }} />
            <Label htmlFor="continuous-inventory-scan" className="cursor-pointer space-y-1 leading-normal">
              <span className="flex items-center gap-2 font-medium"><ClipboardCheck className="h-4 w-4 text-primary" />{t("warehouse.continuousScan", "Inventurmodus: fortlaufend scannen")}</span>
              <span className="block text-xs font-normal text-muted-foreground">{t("warehouse.continuousScanDescription", "Erfasste Artikel bleiben geöffnet, damit du weitere Barcodes direkt hintereinander scannen kannst.")}</span>
            </Label>
          </div>
        )}

        {mode === "scanner" ? (
          <div className="space-y-3">
            <div className="rounded-lg border border-dashed bg-muted/30 p-4 text-sm text-muted-foreground">
              <ScanBarcode className="mb-2 h-7 w-7 text-primary" />
              {t("warehouse.scannerHint", "USB- und Bluetooth-Scanner geben den Code wie eine Tastatur ein. Scanne den Code oder tippe ihn ein und bestätige mit Enter.")}
            </div>
            <Input
              ref={inputRef}
              value={manualCode}
              onChange={(event) => setManualCode(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  void submitCode(manualCode);
                }
              }}
              placeholder={t("warehouse.codePlaceholder", "Barcode eingeben oder scannen")}
              aria-label={t("warehouse.codePlaceholder", "Barcode eingeben oder scannen")}
            />
            <Button type="button" className="w-full" disabled={!manualCode.trim()} onClick={() => void submitCode(manualCode)}>
              {t("warehouse.confirmCode", "Code prüfen")}
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="overflow-hidden rounded-lg bg-black">
              <video ref={videoRef} className="aspect-video w-full object-cover" muted playsInline />
            </div>
            {cameraError ? (
              <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{cameraError}</p>
            ) : (
              <p className="text-sm text-muted-foreground">{t("warehouse.cameraHint", "Halte den Barcode in die Kameramitte. Beim Erkennen wird der Artikel automatisch geöffnet.")}</p>
            )}
            {continuousMode && scanHistory.length > 0 && (
              <div className="rounded-lg border bg-emerald-50/60 p-3 dark:bg-emerald-950/20">
                <p className="mb-2 text-sm font-medium text-emerald-900 dark:text-emerald-200">{t("warehouse.recentScans", "Zuletzt erfasst")}</p>
                <div className="space-y-1.5">
                  {scanHistory.map((entry) => <div key={entry.code} className="flex items-center gap-2 text-sm text-emerald-900/85 dark:text-emerald-100"><CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" /><span className="truncate">{entry.label || entry.code}</span>{entry.label && <span className="truncate text-xs text-emerald-800/65 dark:text-emerald-100/65">{entry.code}</span>}</div>)}
                </div>
              </div>
            )}
          </div>
        )}

        {scanSuccess && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center rounded-lg bg-emerald-950/90 px-6 text-center text-white motion-safe:animate-in motion-safe:fade-in-0 motion-safe:zoom-in-95">
            <CheckCircle2 className="mb-3 h-16 w-16 text-emerald-300" aria-hidden="true" />
            <p className="text-xl font-bold">{t("warehouse.scanSuccess", "Barcode erkannt")}</p>
            <p className="mt-2 break-all text-sm text-emerald-100">{t("warehouse.scanSuccessDescription", { code: scanSuccess, defaultValue: "Der Code {{code}} wurde erfolgreich erfasst." })}</p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
