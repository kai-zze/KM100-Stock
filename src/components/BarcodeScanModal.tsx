import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import jsQR from "jsqr";
import {
  AlertCircle,
  ArrowRight,
  Camera,
  QrCode,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import {
  DEFAULT_FACILITIES,
  Facility,
  InventoryItem,
  Room,
  getFacility,
} from "../types/inventory";
import { findItemByBarcode } from "../utils/barcode";
import { BarcodePreview } from "./BarcodePreview";
import { ConditionBadge } from "./ConditionBadge";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  items: InventoryItem[];
  rooms: Room[];
  facilities?: Facility[];
  onSelectRoomAndItem: (roomId: string, item: InventoryItem) => void;
}

export const BarcodeScanModal: React.FC<Props> = ({
  isOpen,
  onClose,
  items,
  rooms,
  facilities = DEFAULT_FACILITIES,
  onSelectRoomAndItem,
}) => {
  const [scanInput, setScanInput] = useState("");
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);
  const [hasTorch, setHasTorch] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastScanAtRef = useRef<number>(0);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsCameraActive(false);
    setHasTorch(false);
    setTorchOn(false);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      return;
    }
    setScanInput("");
    setCameraError(null);
    const t = setTimeout(() => inputRef.current?.focus(), 60);
    return () => {
      clearTimeout(t);
      stopCamera();
    };
  }, [isOpen, stopCamera]);

  const startCamera = async (overrideDeviceId?: string | null) => {
    setCameraError(null);
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setCameraError(
        "Camera access is not supported in this browser or requires HTTPS.",
      );
      return;
    }

    stopCamera();

    try {
      const targetDeviceId =
        overrideDeviceId !== undefined ? overrideDeviceId : selectedDeviceId;
      const videoConstraints: MediaTrackConstraints = targetDeviceId
        ? { deviceId: { exact: targetDeviceId } }
        : { facingMode: { ideal: "environment" } };

      const stream = await navigator.mediaDevices.getUserMedia({
        video: videoConstraints,
        audio: false,
      });
      streamRef.current = stream;
      setIsCameraActive(true);

      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack) {
        const settings = videoTrack.getSettings?.();
        if (settings?.deviceId) {
          setSelectedDeviceId(settings.deviceId);
        }
        const capabilities = videoTrack.getCapabilities?.() as
          (MediaTrackCapabilities & { torch?: boolean }) | undefined;
        setHasTorch(Boolean(capabilities?.torch));
      }

      if (navigator.mediaDevices.enumerateDevices) {
        navigator.mediaDevices
          .enumerateDevices()
          .then((devices) => {
            setCameras(devices.filter((d) => d.kind === "videoinput"));
          })
          .catch(() => {});
      }

      const BarcodeDetectorCtor = (
        window as unknown as {
          BarcodeDetector?: new (opts: { formats: string[] }) => {
            detect: (
              source: HTMLVideoElement | HTMLCanvasElement,
            ) => Promise<Array<{ rawValue?: string }>>;
          };
        }
      ).BarcodeDetector;
      const nativeDetector = BarcodeDetectorCtor
        ? new BarcodeDetectorCtor({ formats: ["qr_code"] })
        : null;

      // Wait a tick for <video> to mount
      requestAnimationFrame(() => {
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        video.play().catch(() => {});

        const handleDecoded = (raw: string) => {
          const trimmed = raw.trim();
          if (!trimmed) return false;
          try {
            navigator.vibrate?.(50);
          } catch {
            // Haptics unsupported
          }
          setScanInput(trimmed);
          stopCamera();
          return true;
        };

        const scanFrame = async () => {
          if (!streamRef.current || !videoRef.current) return;
          const now = performance.now();
          if (now - lastScanAtRef.current < 80) {
            rafRef.current = requestAnimationFrame(scanFrame);
            return;
          }
          lastScanAtRef.current = now;

          const v = videoRef.current;
          if (v.readyState === v.HAVE_ENOUGH_DATA && v.videoWidth > 0) {
            if (nativeDetector) {
              try {
                const results = await nativeDetector.detect(v);
                const match = results.find((r) => r.rawValue?.trim());
                if (match?.rawValue && handleDecoded(match.rawValue)) {
                  return;
                }
              } catch {
                // Fall back to jsQR below if native detector fails on a frame
              }
            }

            if (!canvasRef.current) {
              canvasRef.current = document.createElement("canvas");
            }
            const canvas = canvasRef.current;
            const maxDim = 640;
            const scale = v.videoWidth > maxDim ? maxDim / v.videoWidth : 1;
            canvas.width = Math.round(v.videoWidth * scale);
            canvas.height = Math.round(v.videoHeight * scale);
            const ctx = canvas.getContext("2d", { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
              const imageData = ctx.getImageData(
                0,
                0,
                canvas.width,
                canvas.height,
              );
              const decoded = jsQR(
                imageData.data,
                imageData.width,
                imageData.height,
                { inversionAttempts: "attemptBoth" },
              );
              if (decoded?.data && handleDecoded(decoded.data)) {
                return;
              }
            }
          }
          rafRef.current = requestAnimationFrame(scanFrame);
        };

        rafRef.current = requestAnimationFrame(scanFrame);
      });
    } catch (err) {
      stopCamera();
      setCameraError(
        err instanceof Error && err.name === "NotAllowedError"
          ? "Camera permission was denied. Allow camera access or type/paste the QR code below."
          : "Unable to access camera. Check device permissions or enter the QR code manually.",
      );
    }
  };

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const nextTorch = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: nextTorch } as MediaTrackConstraintSet],
      });
      setTorchOn(nextTorch);
    } catch {
      // Torch constraint rejected by device
    }
  };

  const switchCamera = () => {
    if (cameras.length < 2) return;
    const currentIndex = cameras.findIndex(
      (c) => c.deviceId === selectedDeviceId,
    );
    const nextDevice = cameras[(currentIndex + 1) % cameras.length];
    if (nextDevice) {
      setSelectedDeviceId(nextDevice.deviceId);
      startCamera(nextDevice.deviceId);
    }
  };

  const matchedItem = useMemo(
    () => findItemByBarcode(items, scanInput),
    [items, scanInput],
  );

  const barcodedItems = useMemo(
    () => items.filter((i) => Boolean(i.barcode || i.batchCode)),
    [items],
  );

  if (!isOpen) return null;

  const matchedRoom = matchedItem
    ? rooms.find((r) => r.id === matchedItem.roomId)
    : undefined;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-0 sm:p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="barcode-scan-title"
    >
      <div className="w-full h-[100dvh] sm:h-auto sm:max-w-lg sm:max-h-[92vh] flex flex-col rounded-none sm:rounded-2xl border-0 sm:border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-primary-200 dark:border-primary-800 bg-primary-50 dark:bg-primary-950/50 text-primary-700 dark:text-primary-400">
              <QrCode size={18} />
            </div>
            <div>
              <h2
                id="barcode-scan-title"
                className="text-base font-heading font-extrabold tracking-tight text-slate-900 dark:text-white"
              >
                QR Code & Batch Lookup
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Scan with your device camera, a QR scanner, or enter an ID
                below.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Input + Camera Toggle */}
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search
                size={15}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400"
              />
              <input
                ref={inputRef}
                type="text"
                value={scanInput}
                onChange={(e) => setScanInput(e.target.value)}
                placeholder="Scan or enter QR code (e.g., KM100-EQ-...)"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 py-2.5 pl-10 pr-3 text-sm font-mono text-slate-900 dark:text-white focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
              />
            </div>

            <button
              type="button"
              onClick={() => (isCameraActive ? stopCamera() : startCamera())}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold shrink-0 cursor-pointer transition-colors ${
                isCameraActive
                  ? "bg-rose-600 hover:bg-rose-700 text-white"
                  : "bg-primary-700 hover:bg-primary-800 text-white"
              }`}
            >
              <Camera size={15} />
              <span>{isCameraActive ? "Stop Camera" : "Use Camera"}</span>
            </button>
          </div>

          {cameraError && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
              <AlertCircle size={15} className="shrink-0 mt-0.5" />
              <span>{cameraError}</span>
            </div>
          )}

          {/* Live Camera Viewfinder */}
          {isCameraActive && (
            <div className="relative overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-950">
              <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                className="w-full h-72 sm:h-56 object-cover"
              />
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="h-36 w-36 rounded-2xl border-2 border-primary-400/90 shadow-[0_0_0_9999px_rgba(2,6,23,0.45)]" />
              </div>
              {(hasTorch || cameras.length > 1) && (
                <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
                  {hasTorch && (
                    <button
                      type="button"
                      onClick={toggleTorch}
                      aria-label={
                        torchOn ? "Turn off flashlight" : "Turn on flashlight"
                      }
                      title={
                        torchOn ? "Turn off flashlight" : "Turn on flashlight"
                      }
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold backdrop-blur cursor-pointer transition-colors ${
                        torchOn
                          ? "bg-amber-500 text-slate-950"
                          : "bg-slate-900/75 text-white hover:bg-slate-900"
                      }`}
                    >
                      <svg
                        width="13"
                        height="13"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
                      </svg>
                      <span>{torchOn ? "Light On" : "Light"}</span>
                    </button>
                  )}
                  {cameras.length > 1 && (
                    <button
                      type="button"
                      onClick={switchCamera}
                      aria-label="Switch camera"
                      title="Switch camera"
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900/75 px-2.5 py-1.5 text-[11px] font-semibold text-white backdrop-blur hover:bg-slate-900 cursor-pointer transition-colors"
                    >
                      <RefreshCw size={13} />
                      <span>Switch</span>
                    </button>
                  )}
                </div>
              )}
              <p className="absolute bottom-2 inset-x-0 text-center text-[11px] font-semibold text-white/90">
                Point camera at an equipment or batch QR sticker
              </p>
            </div>
          )}

          {scanInput.trim() ? (
            matchedItem ? (
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20 p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                      {matchedItem.isBatch
                        ? "Matched Batch Item"
                        : "Matched Equipment"}
                    </span>
                    <h3 className="text-base font-heading font-bold text-slate-900 dark:text-white">
                      {matchedItem.name}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                      Room: {matchedRoom?.name || matchedItem.room || "—"}{" "}
                      &bull; Qty:{" "}
                      <strong className="text-slate-800 dark:text-slate-200">
                        {matchedItem.quantity} {matchedItem.units || "pcs"}
                      </strong>
                    </p>
                  </div>
                  <ConditionBadge
                    condition={
                      matchedItem.status || matchedItem.condition || "Working"
                    }
                  />
                </div>

                <BarcodePreview
                  code={matchedItem.barcode || matchedItem.batchCode || ""}
                  itemName={matchedItem.name}
                  facilityName={(() => {
                    const fac = getFacility(
                      matchedRoom?.facility || matchedItem.facility,
                      facilities,
                    );
                    return fac.fullName || fac.name;
                  })()}
                  isBatch={matchedItem.isBatch}
                  batchCode={matchedItem.batchCode}
                  batchQuantity={matchedItem.quantity}
                />

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      stopCamera();
                      onSelectRoomAndItem(matchedItem.roomId, matchedItem);
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-primary-700 hover:bg-primary-800 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                  >
                    Open Item Details <ArrowRight size={14} />
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 px-4 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                No item matched QR code{" "}
                <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                  {scanInput}
                </span>
                .
              </div>
            )
          ) : (
            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Recently Tagged Items ({barcodedItems.length})
              </p>
              {barcodedItems.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No items have QR codes assigned yet. Edit any item to generate
                  an equipment or batch QR code.
                </p>
              ) : (
                <div className="max-h-[42dvh] sm:max-h-48 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
                  {barcodedItems.slice(0, 8).map((it) => (
                    <button
                      key={it.id}
                      type="button"
                      onClick={() =>
                        setScanInput(it.barcode || it.batchCode || "")
                      }
                      className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer"
                    >
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {it.name}
                      </span>
                      <span className="font-mono text-[11px] text-primary-700 dark:text-primary-400 shrink-0">
                        {it.barcode || it.batchCode}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
