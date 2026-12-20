"use client";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Dialog, DialogPanel } from "@headlessui/react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Maximize2,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

interface MediaViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  media: string[];
  initialIndex?: number;
  username?: string;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 4;
const ZOOM_STEP = 0.5;

function isVideoUrl(url?: string): boolean {
  if (!url) return false;
  const clean = url.split("#")[0].split("?")[0].toLowerCase();
  return (
    clean.endsWith(".mp4") ||
    clean.endsWith(".webm") ||
    clean.endsWith(".mov") ||
    clean.endsWith(".avi") ||
    clean.endsWith(".mkv") ||
    clean.endsWith(".m4v") ||
    url.toLowerCase().includes("/video/upload/") ||
    url.toLowerCase().startsWith("data:video")
  );
}

function getFileExtension(url: string, contentType?: string | null): string {
  const ct = (contentType || "").toLowerCase();
  if (ct.includes("video/mp4")) return ".mp4";
  if (ct.includes("video/webm")) return ".webm";
  if (ct.includes("video/quicktime")) return ".mov";
  if (ct.includes("image/png")) return ".png";
  if (ct.includes("image/webp")) return ".webp";
  if (ct.includes("image/gif")) return ".gif";
  if (ct.includes("image/jpeg") || ct.includes("image/jpg")) return ".jpg";

  const clean = url.split("#")[0].split("?")[0].toLowerCase();
  const known = [".mp4", ".webm", ".mov", ".mkv", ".avi", ".m4v", ".png", ".webp", ".gif", ".jpeg", ".jpg"];
  for (const ext of known) {
    if (clean.endsWith(ext)) return ext;
  }
  return isVideoUrl(url) ? ".mp4" : ".jpg";
}

const MediaViewerModal: React.FC<MediaViewerModalProps> = ({
  isOpen,
  onClose,
  media,
  initialIndex = 0,
  username = "user",
}) => {
  const [currentIndex, setCurrentIndex] = useState<number>(initialIndex);
  const [zoom, setZoom] = useState<number>(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isDownloading, setIsDownloading] = useState<boolean>(false);
  const dragStartRef = useRef<{ x: number; y: number; originX: number; originY: number } | null>(null);
  const mediaRef = useRef<HTMLDivElement>(null);

  const resetTransform = useCallback(() => {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setIsDragging(false);
    dragStartRef.current = null;
  }, []);

  useEffect(() => {
    if (isOpen) {
      const safeIndex =
        media.length > 0 ? Math.min(Math.max(initialIndex, 0), media.length - 1) : 0;
      setCurrentIndex(safeIndex);
      resetTransform();
    }
  }, [isOpen, initialIndex, media.length, resetTransform]);

  const currentUrl = media[currentIndex] || "";
  const isVideo = isVideoUrl(currentUrl);

  const handleNext = useCallback(() => {
    if (media.length <= 1) return;
    resetTransform();
    setCurrentIndex((prev) => (prev + 1) % media.length);
  }, [media.length, resetTransform]);

  const handlePrev = useCallback(() => {
    if (media.length <= 1) return;
    resetTransform();
    setCurrentIndex((prev) => (prev - 1 + media.length) % media.length);
  }, [media.length, resetTransform]);

  const clampZoom = (next: number) =>
    Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(next * 100) / 100));

  const handleZoomIn = useCallback(() => {
    if (isVideo) return;
    setZoom((prev) => clampZoom(prev + ZOOM_STEP));
  }, [isVideo]);

  const handleZoomOut = useCallback(() => {
    if (isVideo) return;
    setZoom((prev) => {
      const next = clampZoom(prev - ZOOM_STEP);
      if (next === 1) setOffset({ x: 0, y: 0 });
      return next;
    });
  }, [isVideo]);

  const handleDoubleClick = () => {
    if (isVideo) return;
    if (zoom > 1) {
      resetTransform();
    } else {
      setZoom(2);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (isVideo) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.25 : -0.25;
    setZoom((prev) => {
      const next = clampZoom(prev + delta);
      if (next === 1) setOffset({ x: 0, y: 0 });
      return next;
    });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLImageElement>) => {
    if (zoom <= 1) return;
    e.preventDefault();
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      originX: offset.x,
      originY: offset.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLImageElement>) => {
    if (!isDragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    const maxPan = (zoom - 1) * 320;
    setOffset({
      x: Math.max(-maxPan, Math.min(maxPan, dragStartRef.current.originX + dx)),
      y: Math.max(-maxPan, Math.min(maxPan, dragStartRef.current.originY + dy)),
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLImageElement>) => {
    if (!isDragging) return;
    setIsDragging(false);
    dragStartRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture already released
    }
  };

  const handleDownload = async () => {
    if (!currentUrl || isDownloading) return;
    setIsDownloading(true);
    const timeStamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    const safeUser = username.replace(/[^a-zA-Z0-9_-]/g, "") || "media";

    try {
      const response = await fetch(currentUrl, { mode: "cors" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const blob = await response.blob();
      const ext = getFileExtension(currentUrl, blob.type);
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = `Chugli-${safeUser}-${timeStamp}${ext}`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
    } catch {
      // Fallback for URLs where CORS prevents fetch()
      const ext = getFileExtension(currentUrl);
      const link = document.createElement("a");
      link.href = currentUrl;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.download = `Chugli-${safeUser}-${timeStamp}${ext}`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } finally {
      setIsDownloading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") handleNext();
      else if (e.key === "ArrowLeft") handlePrev();
      else if (e.key === "+" || e.key === "=") handleZoomIn();
      else if (e.key === "-") handleZoomOut();
      else if (e.key === "0") resetTransform();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose, handleNext, handlePrev, handleZoomIn, handleZoomOut, resetTransform]);

  if (!isOpen || !currentUrl) return null;

  return (
    <Dialog
      open={isOpen}
      onClose={onClose}
      className="fixed inset-0 z-[100000] flex items-center justify-center bg-black/90 backdrop-blur-sm"
    >
      {/* Top Bar */}
      <div className="absolute top-0 left-0 right-0 flex items-center justify-between px-4 py-3 z-50 bg-gradient-to-b from-black/70 to-transparent">
        <span className="text-white/90 text-sm font-semibold px-3 py-1 rounded-full bg-white/10">
          {currentIndex + 1} / {media.length}
        </span>
        <button
          onClick={onClose}
          title="Close (Esc)"
          className="cursor-pointer p-2 rounded-full bg-white/15 hover:bg-red-500 text-white transition-colors"
        >
          <X size={22} />
        </button>
      </div>

      <DialogPanel className="relative w-full h-full flex flex-col items-center justify-center p-4">
        {media.length > 1 && (
          <>
            <button
              onClick={handlePrev}
              title="Previous (←)"
              className="absolute left-3 sm:left-6 top-1/2 -translate-y-1/2 p-2.5 text-white cursor-pointer hover:bg-white/25 rounded-full bg-black/55 border border-white/15 z-50 transition-colors"
            >
              <ChevronLeft size={28} />
            </button>
            <button
              onClick={handleNext}
              title="Next (→)"
              className="absolute right-3 sm:right-6 top-1/2 -translate-y-1/2 p-2.5 text-white cursor-pointer hover:bg-white/25 rounded-full bg-black/55 border border-white/15 z-50 transition-colors"
            >
              <ChevronRight size={28} />
            </button>
          </>
        )}

        <div
          ref={mediaRef}
          onWheel={handleWheel}
          className="flex flex-col items-center justify-center w-full h-[80vh] overflow-hidden select-none"
        >
          {isVideo ? (
            <video
              key={currentUrl}
              src={currentUrl}
              controls
              playsInline
              className="max-w-full max-h-full object-contain rounded-lg shadow-2xl"
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={currentUrl}
              src={currentUrl}
              alt="media preview"
              draggable={false}
              onDoubleClick={handleDoubleClick}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              style={{
                transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})`,
                transition: isDragging ? "none" : "transform 160ms ease-out",
                cursor: zoom > 1 ? (isDragging ? "grabbing" : "grab") : "zoom-in",
              }}
              className="max-w-full max-h-full object-contain rounded-lg shadow-2xl touch-none"
            />
          )}
        </div>

        {/* Bottom Floating Control Bar */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2 px-3 py-2 rounded-2xl bg-neutral-900/85 border border-white/15 backdrop-blur-md z-50">
          {!isVideo && (
            <>
              <button
                onClick={handleZoomOut}
                disabled={zoom <= MIN_ZOOM}
                title="Zoom Out (-)"
                className="text-white cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed bg-white/10 hover:bg-white/20 p-2 rounded-lg transition-colors"
              >
                <ZoomOut size={16} />
              </button>
              <span className="text-white text-xs font-semibold tabular-nums min-w-[44px] text-center">
                {Math.round(zoom * 100)}%
              </span>
              <button
                onClick={handleZoomIn}
                disabled={zoom >= MAX_ZOOM}
                title="Zoom In (+)"
                className="text-white cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed bg-white/10 hover:bg-white/20 p-2 rounded-lg transition-colors"
              >
                <ZoomIn size={16} />
              </button>
              {zoom > 1 && (
                <button
                  onClick={resetTransform}
                  title="Reset Zoom (0)"
                  className="text-white cursor-pointer bg-white/10 hover:bg-white/20 p-2 rounded-lg transition-colors"
                >
                  <RotateCcw size={16} />
                </button>
              )}
              <div className="w-px h-5 bg-white/20 mx-1" />
            </>
          )}

          <button
            onClick={() => {
              if (document.fullscreenElement) {
                document.exitFullscreen();
              } else if (mediaRef.current) {
                mediaRef.current.requestFullscreen();
              }
            }}
            className="text-white cursor-pointer bg-white/10 hover:bg-white/20 px-3 py-1.5 rounded-lg flex items-center gap-1.5 text-sm font-medium transition-colors"
          >
            <Maximize2 size={15} /> Fullscreen
          </button>

          <button
            onClick={handleDownload}
            disabled={isDownloading}
            className="text-white cursor-pointer disabled:opacity-60 bg-emerald-600 hover:bg-emerald-500 px-3.5 py-1.5 rounded-lg flex items-center gap-1.5 text-sm font-semibold transition-colors"
          >
            {isDownloading ? (
              <>
                <Loader2 size={15} className="animate-spin" /> Downloading...
              </>
            ) : (
              <>
                <Download size={15} /> Download {isVideo ? "Video" : "Image"}
              </>
            )}
          </button>
        </div>
      </DialogPanel>
    </Dialog>
  );
};

export default MediaViewerModal;
