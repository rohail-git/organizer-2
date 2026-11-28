"use client";

import { useState, useRef, useEffect } from "react";
import { X, ChevronLeft, ChevronRight, Download, RotateCcw, RotateCw, ZoomIn, ZoomOut } from "lucide-react";
// All used
import { Button } from "./ui/Button";
import { cn } from "@/lib/utils";
import type { ImageFile } from "@/lib/utils";

interface ImagePreviewModalProps {
  image: ImageFile | null;
  onClose: () => void;
  onPrevious?: () => void;
  onNext?: () => void;
  hasPrevious?: boolean;
  hasNext?: boolean;
}

export function ImagePreviewModal({
  image,
  onClose,
  onPrevious,
  onNext,
  hasPrevious,
  hasNext,
}: ImagePreviewModalProps) {
  const [scale, setScale] = useState(1);
  const [rotation, setRotation] = useState(0);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft" && hasPrevious) onPrevious?.();
      if (e.key === "ArrowRight" && hasNext) onNext?.();
      if (e.key === "=" || e.key === "+") setScale((s) => Math.min(s * 1.2, 5));
      if (e.key === "-") setScale((s) => Math.max(s / 1.2, 0.2));
      if (e.key === "0") {
        setScale(1);
        setRotation(0);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, onPrevious, onNext, hasPrevious, hasNext]);

  if (!image) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/95"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Image preview"
    >
      <div className="relative w-full h-full max-w-7xl max-h-[90vh] flex flex-col p-4">
        {/* Header */}
        <div className="flex items-center justify-between mb-4 text-slate-300">
          <div className="flex items-center gap-4">
            <span className="text-sm font-mono truncate max-w-[300px]">
              {image.pathname.split("/").pop()}
            </span>
            <span className="text-xs text-slate-500">
              {Math.round(image.size / 1024)} KB · {image.bucket}
              {image.folder && ` · ${image.folder}`}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); downloadImage(image); }}>
              <Download className="w-4 h-4" />
            </Button>
            <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); setRotation((r) => (r + 90) % 360); }}>
              <RotateCw className="w-4 h-4" />
            </Button>
            <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); onClose(); }}>
              <X className="w-5 h-5" />
            </Button>
          </div>
        </div>

        {/* Image */}
        <div
          className="flex-1 flex items-center justify-center overflow-auto relative"
          onClick={(e) => e.stopPropagation()}
        >
          <div
            className={cn(
              "transition-transform duration-200",
              `transform scale-${scale >= 1 ? 100 : Math.round(scale * 100)} rotate-${rotation}`
            )}
            style={{ transformOrigin: "center center" }}
          >
            <img
              ref={imgRef}
              src={image.url}
              alt={image.pathname.split("/").pop() || "preview"}
              className="max-w-full max-h-[80vh] object-contain"
              onLoad={() => setScale(1)}
            />
          </div>
        </div>

        {/* Controls */}
        <div className="flex items-center justify-center gap-4 mt-4 p-4 bg-slate-900/50 rounded-xl border border-slate-800">
          <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); onPrevious?.(); }} disabled={!hasPrevious}>
            <ChevronLeft className="w-4 h-4" />
          </Button>

          <div className="flex items-center gap-2 text-slate-300 text-sm">
            <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); setScale((s) => Math.max(s / 1.2, 0.2)); }}>
              <ZoomOut className="w-4 h-4" />
            </Button>
            <span className="w-16 text-center">{Math.round(scale * 100)}%</span>
            <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); setScale((s) => Math.min(s * 1.2, 5)); }}>
              <ZoomIn className="w-4 h-4" />
            </Button>
          </div>

          <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); setScale(1); setRotation(0); }}>
            <RotateCcw className="w-4 h-4" />
            Reset
          </Button>

          <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); onNext?.(); }} disabled={!hasNext}>
            <ChevronRight className="w-4 h-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}

async function downloadImage(image: ImageFile) {
  try {
    const response = await fetch(image.url);
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = image.pathname.split("/").pop() || "image";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  } catch {
    // Fallback to direct link
    const a = document.createElement("a");
    a.href = image.url;
    a.download = image.pathname.split("/").pop() || "image";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }
}