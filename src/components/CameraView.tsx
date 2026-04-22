// Minimal, performant camera preview for Live Coach.
// Front/back switching, mirror on front, graceful permission handling.
// Architected so a future pose-detection layer can be added without UI changes.

import { useEffect, useRef, useState } from "react";
import { Camera, CameraOff, RefreshCw, AlertTriangle } from "lucide-react";

type Facing = "user" | "environment";

export function CameraView({
  active,
  setupHint,
  onToggle,
}: {
  active: boolean;
  setupHint?: string;
  onToggle: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facing, setFacing] = useState<Facing>("environment");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Start/stop stream when `active` or `facing` changes.
  useEffect(() => {
    let cancelled = false;

    async function start() {
      setError(null);
      setLoading(true);
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error("Camera not supported on this browser.");
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facing },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Camera unavailable";
        if (!cancelled) setError(msg);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    function stop() {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      if (videoRef.current) videoRef.current.srcObject = null;
    }

    if (active) start();
    else stop();

    return () => {
      cancelled = true;
      stop();
    };
  }, [active, facing]);

  if (!active) {
    return (
      <button
        onClick={onToggle}
        className="w-full rounded-xl px-4 py-3 flex items-center gap-3 active:scale-[0.99] transition"
        style={{
          background: "oklch(0.16 0.008 270)",
          border: "1px solid oklch(0.30 0.01 270)",
        }}
      >
        <div
          className="w-9 h-9 rounded-lg flex items-center justify-center"
          style={{
            background: "oklch(0.62 0.22 40 / 0.18)",
            color: "var(--color-ember)",
          }}
        >
          <Camera size={16} />
        </div>
        <div className="flex-1 text-left">
          <div className="text-display text-sm leading-tight">Enable Camera</div>
          <div className="text-mono text-[10px] text-muted-foreground mt-0.5">
            Train under IRONCLAD's eye.
          </div>
        </div>
        <span
          className="text-stencil text-[9px] px-2 py-1 rounded"
          style={{ background: "oklch(0.20 0.01 270)", color: "var(--color-ember)" }}
        >
          ON
        </span>
      </button>
    );
  }

  return (
    <div
      className="rounded-2xl overflow-hidden relative"
      style={{
        background: "oklch(0.10 0.005 270)",
        border: "1px solid oklch(0.30 0.01 270)",
        aspectRatio: "3 / 4",
      }}
    >
      {/* Video */}
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        className="absolute inset-0 w-full h-full object-cover"
        style={{
          transform: facing === "user" ? "scaleX(-1)" : undefined,
          background: "black",
        }}
      />

      {/* Loading state */}
      {loading && !error && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="text-mono text-[11px] text-muted-foreground">
            Activating camera…
          </div>
        </div>
      )}

      {/* Error state */}
      {error && (
        <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center gap-2">
          <AlertTriangle size={20} style={{ color: "oklch(0.75 0.15 30)" }} />
          <div className="text-display text-sm">Camera blocked</div>
          <div className="text-mono text-[10px] text-muted-foreground max-w-[220px]">
            {error}
          </div>
        </div>
      )}

      {/* Top overlay: setup hint */}
      {setupHint && !error && (
        <div
          className="absolute top-2 left-2 right-2 rounded-lg px-3 py-2 backdrop-blur-md"
          style={{
            background: "oklch(0.10 0.005 270 / 0.7)",
            border: "1px solid oklch(0.30 0.01 270 / 0.7)",
          }}
        >
          <div className="text-stencil text-[9px]" style={{ color: "var(--color-ember)" }}>
            CAMERA SETUP
          </div>
          <div className="text-mono text-[10px] mt-0.5 leading-snug">{setupHint}</div>
        </div>
      )}

      {/* Controls */}
      <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-2">
        <button
          onClick={onToggle}
          className="px-3 py-2 rounded-lg flex items-center gap-1.5 backdrop-blur-md"
          style={{
            background: "oklch(0.10 0.005 270 / 0.7)",
            border: "1px solid oklch(0.30 0.01 270 / 0.7)",
          }}
          aria-label="Disable camera"
        >
          <CameraOff size={14} />
          <span className="text-stencil text-[9px]">OFF</span>
        </button>
        <button
          onClick={() => setFacing((f) => (f === "user" ? "environment" : "user"))}
          className="px-3 py-2 rounded-lg flex items-center gap-1.5 backdrop-blur-md"
          style={{
            background: "oklch(0.10 0.005 270 / 0.7)",
            border: "1px solid oklch(0.30 0.01 270 / 0.7)",
          }}
          aria-label="Switch camera"
        >
          <RefreshCw size={14} />
          <span className="text-stencil text-[9px]">FLIP</span>
        </button>
      </div>

      {/* Live indicator */}
      {!error && !loading && (
        <div className="absolute top-2 right-2 flex items-center gap-1 px-2 py-1 rounded-full backdrop-blur-md"
          style={{
            background: "oklch(0.10 0.005 270 / 0.7)",
            border: "1px solid oklch(0.62 0.22 40 / 0.5)",
          }}
        >
          <span
            className="w-1.5 h-1.5 rounded-full animate-pulse"
            style={{ background: "var(--color-ember)" }}
          />
          <span className="text-stencil text-[9px]" style={{ color: "var(--color-ember)" }}>
            LIVE
          </span>
        </div>
      )}
    </div>
  );
}
