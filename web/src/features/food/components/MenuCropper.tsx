import {PointerEvent, useRef} from 'react';
import {useTranslation} from 'react-i18next';
import {cropBetween, NO_CROP, setSide} from '../crop';
import type {Crop} from '../types';

const SIDES: (keyof Crop)[] = ['top', 'bottom', 'left', 'right'];

// Preview of the chosen photo. Drag on it to keep a part, or use the four sliders (keyboard friendly).
export default function MenuCropper({url, crop, onChange}: {url: string; crop: Crop; onChange: (crop: Crop) => void}) {
  const {t} = useTranslation();
  const start = useRef<{x: number; y: number} | null>(null);

  const point = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    return {x: ((e.clientX - box.left) / box.width) * 100, y: ((e.clientY - box.top) / box.height) * 100};
  };
  const drag = (e: PointerEvent<HTMLDivElement>) => {
    const next = start.current && cropBetween(start.current, point(e));
    if (next) {
      onChange(next);
    }
  };

  return (
    <div className="space-y-3">
      <div
        data-testid="crop-area"
        className="relative mx-auto w-fit cursor-crosshair touch-none overflow-hidden rounded-xl select-none"
        onPointerDown={e => {
          start.current = point(e);
        }}
        onPointerMove={drag}
        onPointerUp={e => {
          drag(e);
          start.current = null;
        }}
        onPointerLeave={() => {
          start.current = null;
        }}>
        {/* the address comes from a chosen file: escaped before it reaches the page (CodeQL js/xss-through-dom) */}
        <img src={encodeURI(url)} alt={t('food.upload.preview')} draggable={false} className="max-h-96 w-auto" />
        <div
          data-testid="crop-box"
          className="pointer-events-none absolute border-2 border-white shadow-[0_0_0_999px_rgba(15,23,42,0.55)]"
          style={{left: `${crop.left}%`, top: `${crop.top}%`, right: `${crop.right}%`, bottom: `${crop.bottom}%`}}
        />
      </div>
      <p className="text-xs text-slate-500">{t('food.upload.cropHint')}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {SIDES.map(side => (
          <label key={side} className="flex items-center gap-2 text-sm text-slate-700">
            <span className="w-24 shrink-0">{t(`food.upload.sides.${side}`)}</span>
            <input
              type="range"
              min={0}
              max={90}
              value={crop[side]}
              aria-label={t(`food.upload.sides.${side}`)}
              onChange={e => onChange(setSide(crop, side, Number(e.target.value)))}
              className="w-full accent-brand-700"
            />
          </label>
        ))}
      </div>
      <button type="button" className="btn btn-outline" onClick={() => onChange(NO_CROP)}>
        {t('food.upload.resetCrop')}
      </button>
    </div>
  );
}
