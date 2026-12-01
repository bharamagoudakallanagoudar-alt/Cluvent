/**
 * client/src/pages/club/ClubDoorScan.jsx
 *
 * Club Lead Door Check-in Scanner (/club/events/:eventId/scan):
 * - Manual QR token entry + native BarcodeDetector camera scan (no new npm packages)
 * - Core Rule 9: Pauses camera detection and shows "Processing..." while scan is in-flight
 * - Privacy: Displays only last 4 chars (••••XXXX) in UI/recent log, clears input after submit,
 *   never stores QR tokens in localStorage or URL
 * - Cleans up camera MediaStream + loop on unmount and document visibilitychange (tab hidden)
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getEventOverview, scanAttendance } from "../../api/club.js";
import {
  formatIstDateTimeReadable,
  getEventStatusMeta,
  mapScanApiResult,
} from "../../utils/clubHelpers.js";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Camera,
  CameraOff,
  CheckCircle2,
  Loader2,
  QrCode,
  RefreshCw,
} from "lucide-react";

const MAX_RECENT_SCANS = 15;

export default function ClubDoorScan() {
  const { eventId } = useParams();

  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  const [tokenInput, setTokenInput] = useState("");
  const [isScanning, setIsScanning] = useState(false);
  const [lastResult, setLastResult] = useState(null);
  const [recentScans, setRecentScans] = useState([]);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState(null);

  const isScanningRef = useRef(false);
  const cameraActiveRef = useRef(false);
  const streamRef = useRef(null);
  const videoRef = useRef(null);
  const scanTimerRef = useRef(null);
  const detectorRef = useRef(null);
  const mountedRef = useRef(true);

  const abortRef = useRef(null);
  const reqIdRef = useRef(0);

  const hasBarcodeDetector =
    typeof window !== "undefined" &&
    "BarcodeDetector" in window &&
    Boolean(navigator?.mediaDevices?.getUserMedia);

  const loadOverview = useCallback(
    async ({ silent = false } = {}) => {
      if (!eventId) return;
      if (abortRef.current) abortRef.current.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const reqId = ++reqIdRef.current;

      if (!silent) {
        setLoading(true);
        setLoadError(null);
      }

      try {
        const res = await getEventOverview(eventId, { signal: controller.signal });
        if (reqId !== reqIdRef.current) return;
        setOverview(res?.data || null);
      } catch (err) {
        if (err?.name === "AbortError" || err?.code === "ERR_CANCELED") return;
        if (reqId !== reqIdRef.current) return;
        setLoadError(err?.data?.message || err?.message || "Failed to load event header.");
      } finally {
        if (reqId === reqIdRef.current) {
          setLoading(false);
        }
      }
    },
    [eventId]
  );

  const stopCamera = useCallback(() => {
    cameraActiveRef.current = false;
    if (scanTimerRef.current) {
      window.clearTimeout(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // ignore track stop error
        }
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      try {
        videoRef.current.srcObject = null;
      } catch {
        // ignore cleanup error
      }
    }
    if (mountedRef.current) {
      setCameraActive(false);
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    loadOverview();

    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopCamera();
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      mountedRef.current = false;
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      stopCamera();
      if (abortRef.current) abortRef.current.abort();
    };
  }, [loadOverview, stopCamera]);

  const submitScan = useCallback(
    async (rawToken) => {
      const cleanToken = typeof rawToken === "string" ? rawToken.trim() : "";
      if (!cleanToken) return false;
      if (isScanningRef.current) return false;

      isScanningRef.current = true;
      setIsScanning(true);

      let mapped;
      try {
        const res = await scanAttendance({ eventId, qrToken: cleanToken });
        mapped = mapScanApiResult({ ok: true, data: res, token: cleanToken });
        loadOverview({ silent: true });
      } catch (err) {
        mapped = mapScanApiResult({ ok: false, err, token: cleanToken });
      } finally {
        isScanningRef.current = false;
        if (mountedRef.current) {
          setIsScanning(false);
        }
      }

      if (mountedRef.current && mapped) {
        const entry = {
          ...mapped,
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          scannedAt: new Date().toISOString(),
        };
        setLastResult(entry);
        setRecentScans((prev) => [entry, ...prev].slice(0, MAX_RECENT_SCANS));
      }
      return true;
    },
    [eventId, loadOverview]
  );

  const scheduleCameraTick = useCallback(
    (delayMs = 300) => {
      if (!cameraActiveRef.current) return;
      if (scanTimerRef.current) window.clearTimeout(scanTimerRef.current);

      scanTimerRef.current = window.setTimeout(async () => {
        if (!cameraActiveRef.current) return;

        if (isScanningRef.current) {
          scheduleCameraTick(250);
          return;
        }

        const videoEl = videoRef.current;
        const detector = detectorRef.current;
        if (videoEl && detector && videoEl.readyState >= 2) {
          try {
            const barcodes = await detector.detect(videoEl);
            if (!cameraActiveRef.current) return;
            const match = Array.isArray(barcodes)
              ? barcodes.find((b) => typeof b?.rawValue === "string" && b.rawValue.trim())
              : null;
            if (match) {
              await submitScan(match.rawValue);
              if (cameraActiveRef.current) {
                scheduleCameraTick(900);
              }
              return;
            }
          } catch {
            // Transient frame decode errors are safe to ignore while camera streams
          }
        }

        if (cameraActiveRef.current) {
          scheduleCameraTick(300);
        }
      }, delayMs);
    },
    [submitScan]
  );

  const startCamera = async () => {
    setCameraError(null);
    if (!hasBarcodeDetector) {
      setCameraError(
        "This browser does not support native BarcodeDetector camera scanning. Use manual QR token entry below."
      );
      return;
    }

    try {
      detectorRef.current = new window.BarcodeDetector({ formats: ["qr_code"] });
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });

      if (!mountedRef.current) {
        for (const t of stream.getTracks()) t.stop();
        return;
      }

      streamRef.current = stream;
      cameraActiveRef.current = true;
      setCameraActive(true);

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }

      scheduleCameraTick(300);
    } catch (err) {
      stopCamera();
      const name = err?.name || "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        setCameraError(
          "Camera permission was denied. Allow camera access in your browser settings or use manual QR token entry."
        );
      } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        setCameraError("No camera device found. Use manual QR token entry below.");
      } else {
        setCameraError(err?.message || "Could not start camera scanner.");
      }
    }
  };

  const handleManualSubmit = async (e) => {
    e.preventDefault();
    const raw = tokenInput.trim();
    if (!raw || isScanningRef.current) return;
    setTokenInput("");
    await submitScan(raw);
  };

  const event = overview?.event || null;
  const stats = overview?.stats || null;
  const statusMeta = getEventStatusMeta(event?.status);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={`/club/events/${encodeURIComponent(eventId || "")}`}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-muted hover:text-ink transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Back to Event Detail</span>
        </Link>
        <Link
          to="/club"
          className="text-xs font-bold text-muted hover:text-ink transition-colors"
        >
          Club Dashboard
        </Link>
      </div>

      {/* Event Header */}
      {loading && !event ? (
        <div className="h-24 rounded-2xl cv-skeleton animate-pulse" />
      ) : loadError && !event ? (
        <div className="rounded-2xl border cv-error-state p-4 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{loadError}</span>
          </div>
          <button
            type="button"
            onClick={() => loadOverview()}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border font-bold cv-error-retry"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      ) : (
        <div className="rounded-2xl border border-line bg-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${statusMeta.chipClass}`}
              >
                {statusMeta.label}
              </span>
              <span className="text-[11px] font-bold text-muted">Door Check-In Scanner</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-ink truncate">
              {event?.title || "Event Door Scan"}
            </h1>
            <p className="text-xs text-muted">
              {formatIstDateTimeReadable(event?.startTime)} —{" "}
              {formatIstDateTimeReadable(event?.endTime)} • {event?.venueId?.name || "Venue TBA"}
            </p>
          </div>
          <div className="rounded-xl border border-line bg-raised px-4 py-2.5 text-center shrink-0">
            <div className="text-[10px] font-semibold text-muted uppercase">Checked In</div>
            <div className="text-lg font-black text-ink tabular-nums">
              {stats?.attendanceCount ?? 0} / {stats?.registrationsCount ?? 0}
            </div>
          </div>
        </div>
      )}

      {event && event.status !== "approved" && (
        <div role="alert" className="rounded-2xl border tone-warning p-3.5 text-xs flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            This event status is <strong>{statusMeta.label}</strong>. The server only allows
            check-ins for <strong>Approved</strong> events within their check-in window.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Scanner Controls */}
        <section className="rounded-2xl border border-line bg-card p-5 space-y-5">
          <div className="space-y-1">
            <h2 className="text-base font-black text-ink flex items-center gap-2">
              <QrCode className="w-4 h-4 text-accent" aria-hidden="true" />
              <span>Scan Attendee QR</span>
            </h2>
            <p className="text-xs text-muted">
              Enter a QR token manually or enable camera scanning. Each scan waits for server
              confirmation before accepting the next code.
            </p>
          </div>

          {/* Manual Token Form */}
          <form onSubmit={handleManualSubmit} className="space-y-2.5">
            <label htmlFor="door-scan-token" className="block text-xs font-bold text-ink">
              QR Token
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="door-scan-token"
                type="text"
                autoComplete="off"
                spellCheck={false}
                disabled={isScanning}
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                placeholder="Paste or type student QR token..."
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-line bg-raised text-ink text-xs font-mono disabled:opacity-60 focus:outline-none focus:border-accent"
              />
              <button
                type="submit"
                disabled={isScanning || !tokenInput.trim()}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-accent text-onaccent text-xs font-bold hover:opacity-90 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent shrink-0"
              >
                {isScanning && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                <span>{isScanning ? "Processing..." : "Verify & Check In"}</span>
              </button>
            </div>
          </form>

          {/* Processing indicator (Core Rule 9) */}
          {isScanning && (
            <div
              role="status"
              aria-live="assertive"
              className="rounded-xl border tone-info p-3.5 text-xs font-bold flex items-center gap-2"
            >
              <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
              <span>Processing... Scanner paused until server replies.</span>
            </div>
          )}

          {/* Latest Scan Result */}
          {!isScanning && lastResult && (
            <div
              role="status"
              aria-live="polite"
              className={`rounded-2xl border p-4 text-xs space-y-1 ${lastResult.tone}`}
            >
              <div className="flex items-center justify-between gap-2 font-bold">
                <span className="inline-flex items-center gap-1.5">
                  {lastResult.kind === "success" ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>{lastResult.title}</span>
                </span>
                <span className="font-mono text-[11px]">{lastResult.tokenTail}</span>
              </div>
              <p className="leading-relaxed">{lastResult.message}</p>
            </div>
          )}

          {/* Camera BarcodeDetector Scanner */}
          <div className="pt-3 border-t border-line space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-ink">Camera QR Scanner</span>
              {hasBarcodeDetector && (
                <button
                  type="button"
                  onClick={cameraActive ? stopCamera : startCamera}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-line bg-raised text-ink text-xs font-bold hover:border-accent focus-visible:outline-2 focus-visible:outline-accent"
                >
                  {cameraActive ? (
                    <>
                      <CameraOff className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Stop Camera</span>
                    </>
                  ) : (
                    <>
                      <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Start Camera Scan</span>
                    </>
                  )}
                </button>
              )}
            </div>

            {!hasBarcodeDetector && (
              <div className="rounded-xl border tone-info p-3 text-[11px] leading-relaxed">
                Native camera QR detection (<code>BarcodeDetector</code>) is not supported in this
                browser. Use manual QR token entry above.
              </div>
            )}

            {cameraError && (
              <div role="alert" className="rounded-xl border tone-danger p-3 text-xs">
                {cameraError}
              </div>
            )}

            {cameraActive && (
              <div className="relative rounded-2xl overflow-hidden border border-line bg-black aspect-video">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
                {isScanning && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/60 text-white text-xs font-bold">
                    Processing...
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Session Recent Scans (Last 4 chars only, in-memory) */}
        <section className="rounded-2xl border border-line bg-card p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-black text-ink">Recent Scans (This Session)</h2>
            <span className="text-[11px] text-muted font-semibold">Masked token tail only</span>
          </div>

          {recentScans.length === 0 ? (
            <div className="rounded-2xl border cv-empty-state p-6 text-center text-xs">
              No QR tokens scanned in this session yet.
            </div>
          ) : (
            <ul className="space-y-2" aria-label="Recent scan log">
              {recentScans.map((item) => (
                <li
                  key={item.id}
                  className="rounded-xl border border-line bg-raised p-3 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-bold ${item.tone}`}
                    >
                      {item.title}
                    </span>
                    <span className="font-mono text-[11px] font-bold text-ink">
                      {item.tokenTail}
                    </span>
                  </div>
                  <p className="text-[11px] text-muted leading-snug">{item.message}</p>
                  <div className="text-[10px] text-muted">
                    {formatIstDateTimeReadable(item.scannedAt)}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
