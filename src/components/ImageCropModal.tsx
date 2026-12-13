import React, { useEffect, useRef, useState } from 'react';
import { Check, Crop, RotateCcw, X, ZoomIn } from 'lucide-react';
import type { NewspaperElement } from '../types/newspaper';

interface ImageCropModalProps {
  element: NewspaperElement;
  onClose: () => void;
  onApply: (updated: NewspaperElement) => void;
}

const ASPECT_PRESETS = [
  { id: 'free', label: 'Free', ratio: null },
  { id: '16:9', label: '16:9', ratio: 16 / 9 },
  { id: '4:3', label: '4:3', ratio: 4 / 3 },
  { id: '3:2', label: '3:2', ratio: 3 / 2 },
  { id: '1:1', label: '1:1', ratio: 1 },
  { id: '3:4', label: '3:4', ratio: 3 / 4 },
];

export const ImageCropModal: React.FC<ImageCropModalProps> = ({
  element,
  onClose,
  onApply,
}) => {
  const image = element.image!;
  const [xPct, setXPct] = useState(image.crop.xPct);
  const [yPct, setYPct] = useState(image.crop.yPct);
  const [zoom, setZoom] = useState(image.crop.zoom);
  const [aspectId, setAspectId] = useState(image.crop.aspectRatio || 'free');
  const [cropBox, setCropBox] = useState(
    image.crop.cropBox || { x: 0, y: 0, width: 1, height: 1 }
  );
  const containerRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef<{ startX: number; startY: number; origBox: typeof cropBox } | null>(
    null
  );

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const d = draggingRef.current;
      const box = containerRef.current;
      if (!d || !box) return;
      const rect = box.getBoundingClientRect();
      const dx = (e.clientX - d.startX) / rect.width;
      const dy = (e.clientY - d.startY) / rect.height;
      const nextX = Math.max(0, Math.min(1 - d.origBox.width, d.origBox.x + dx));
      const nextY = Math.max(0, Math.min(1 - d.origBox.height, d.origBox.y + dy));
      setCropBox({ ...d.origBox, x: nextX, y: nextY });
    };
    const onUp = () => {
      draggingRef.current = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, []);

  const applyAspectPreset = (id: string) => {
    setAspectId(id);
    const preset = ASPECT_PRESETS.find((p) => p.id === id);
    if (!preset || !preset.ratio) {
      setCropBox({ x: 0, y: 0, width: 1, height: 1 });
      return;
    }
    const r = preset.ratio;
    if (r >= 1) {
      const h = Math.min(1, 0.85 / r);
      const w = Math.min(1, h * r);
      setCropBox({ x: (1 - w) / 2, y: (1 - h) / 2, width: w, height: h });
    } else {
      const h = 0.9;
      const w = Math.min(1, h * r);
      setCropBox({ x: (1 - w) / 2, y: (1 - h) / 2, width: w, height: h });
    }
  };

  const handleBakeAndSave = async () => {
    // If cropBox is smaller than full frame, bake a crisp high-res cropped image on canvas
    const isCropped =
      cropBox.x > 0.005 ||
      cropBox.y > 0.005 ||
      cropBox.width < 0.995 ||
      cropBox.height < 0.995;

    if (isCropped && image.src.startsWith('data:image/')) {
      try {
        const imgEl = new Image();
        await new Promise<void>((resolve, reject) => {
          imgEl.onload = () => resolve();
          imgEl.onerror = () => reject(new Error('Image load failed'));
          imgEl.src = image.src;
        });
        const sx = Math.round(cropBox.x * imgEl.naturalWidth);
        const sy = Math.round(cropBox.y * imgEl.naturalHeight);
        const sw = Math.max(20, Math.round(cropBox.width * imgEl.naturalWidth));
        const sh = Math.max(20, Math.round(cropBox.height * imgEl.naturalHeight));

        const canvas = document.createElement('canvas');
        canvas.width = sw;
        canvas.height = sh;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(imgEl, sx, sy, sw, sh, 0, 0, sw, sh);
          const isPng = image.src.startsWith('data:image/png');
          const bakedUrl = canvas.toDataURL(isPng ? 'image/png' : 'image/jpeg', 0.95);
          onApply({
            ...element,
            image: {
              ...image,
              src: bakedUrl,
              naturalWidth: sw,
              naturalHeight: sh,
              crop: { xPct, yPct, zoom, aspectRatio: aspectId },
            },
          });
          onClose();
          return;
        }
      } catch {
        // Fallback to non-destructive cropBox below
      }
    }

    onApply({
      ...element,
      image: {
        ...image,
        crop: {
          xPct,
          yPct,
          zoom,
          aspectRatio: aspectId,
          cropBox: isCropped ? cropBox : undefined,
        },
      },
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-3xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Crop className="w-4 h-4 text-amber-600" />
            <h2 className="text-sm font-bold text-slate-900">
              छायाचित्र क्रॉप आणि मांडणी (Crop & Position)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded hover:bg-slate-100 text-slate-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 grid grid-cols-1 md:grid-cols-3 gap-5 overflow-y-auto">
          {/* Interactive Crop Preview */}
          <div className="md:col-span-2 bg-slate-900 rounded-lg p-4 flex items-center justify-center min-h-[320px]">
            <div ref={containerRef} className="relative inline-block max-w-full max-h-[380px] select-none">
              <img
                src={image.src}
                alt={image.alt}
                referrerPolicy="no-referrer"
                style={{
                  transform: `scale(${zoom})`,
                  transformOrigin: `${xPct}% ${yPct}%`,
                }}
                className="max-h-[360px] max-w-full block object-contain opacity-90"
              />
              {/* Draggable Crop Box */}
              <div
                onPointerDown={(e) => {
                  e.stopPropagation();
                  draggingRef.current = {
                    startX: e.clientX,
                    startY: e.clientY,
                    origBox: cropBox,
                  };
                }}
                style={{
                  left: `${cropBox.x * 100}%`,
                  top: `${cropBox.y * 100}%`,
                  width: `${cropBox.width * 100}%`,
                  height: `${cropBox.height * 100}%`,
                  boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.55)',
                }}
                className="absolute border-2 border-amber-400 cursor-move"
              >
                <div className="w-full h-full grid grid-cols-3 grid-rows-3 pointer-events-none">
                  {Array.from({ length: 9 }).map((_, idx) => (
                    <div key={idx} className="border border-white/25" />
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Controls */}
          <div className="space-y-4">
            <div>
              <span className="text-xs font-bold text-slate-700 block mb-1.5">
                Aspect Ratio Presets
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {ASPECT_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyAspectPreset(p.id)}
                    className={`py-1.5 rounded text-xs font-semibold border ${
                      aspectId === p.id
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-1">
                <span className="flex items-center gap-1">
                  <ZoomIn className="w-3.5 h-3.5" /> Zoom
                </span>
                <span className="font-ui-mono">{zoom.toFixed(2)}x</span>
              </label>
              <input
                type="range"
                min={1}
                max={2.5}
                step={0.05}
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                className="w-full"
              />
            </div>

            <div>
              <label className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-1">
                <span>Focal X</span>
                <span className="font-ui-mono">{xPct}%</span>
              </label>
              <input
                type="range"
                min={0}
                max={100}
                value={xPct}
                onChange={(e) => setXPct(Number(e.target.value))}
                className="w-full"
              />
            </div>

            <div>
              <label className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-1">
                <span>Focal Y</span>
                <span className="font-ui-mono">{yPct}%</span>
              </label>
              <input
                type="range"
                min={0}
                max={100}
                value={yPct}
                onChange={(e) => setYPct(Number(e.target.value))}
                className="w-full"
              />
            </div>

            <div>
              <label className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-1">
                <span>Crop Box Scale</span>
                <span className="font-ui-mono">{Math.round(cropBox.width * 100)}%</span>
              </label>
              <input
                type="range"
                min={0.3}
                max={1}
                step={0.02}
                value={cropBox.width}
                onChange={(e) => {
                  const w = Number(e.target.value);
                  const ratio = cropBox.height / cropBox.width || 1;
                  const h = Math.min(1, w * ratio);
                  setCropBox({
                    x: Math.min(1 - w, cropBox.x),
                    y: Math.min(1 - h, cropBox.y),
                    width: w,
                    height: h,
                  });
                }}
                className="w-full"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                setXPct(50);
                setYPct(50);
                setZoom(1);
                setAspectId('free');
                setCropBox({ x: 0, y: 0, width: 1, height: 1 });
              }}
              className="w-full py-1.5 rounded border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset Crop
            </button>
          </div>
        </div>

        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-white"
          >
            रद्द करा
          </button>
          <button
            type="button"
            onClick={handleBakeAndSave}
            className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5"
          >
            <Check className="w-3.5 h-3.5 text-amber-400" />
            <span>लागू करा (Apply Crop)</span>
          </button>
        </div>
      </div>
    </div>
  );
};
