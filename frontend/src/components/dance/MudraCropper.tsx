import { useRef, useState } from 'react'
import { Crop, Eye, EyeOff, RotateCcw } from 'lucide-react'
import type { CropBox, LocalizationResponse } from '../../lib/mudra'
import { cn } from '../../lib/cn'

const HAND_CONNECTIONS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
]

export function MudraCropper({
  imageUrl,
  localization,
  inputMode,
  cropBox,
  selectedHandIndex,
  onChangeMode,
  onChangeCrop,
  onSelectHand,
}: {
  imageUrl: string
  localization: LocalizationResponse | null
  inputMode: 'original_hand_image' | 'automatic_hand_crop' | 'manual_hand_crop'
  cropBox: CropBox
  selectedHandIndex: number | null
  onChangeMode: (mode: 'original_hand_image' | 'automatic_hand_crop' | 'manual_hand_crop') => void
  onChangeCrop: (box: CropBox) => void
  onSelectHand: (index: number | null, box: CropBox | null) => void
}) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [dragging, setDragging] = useState<{ startX: number; startY: number } | null>(null)
  const [showLandmarks, setShowLandmarks] = useState(true)

  const hasLandmarks = Boolean(localization?.hands.some((h) => h.landmarks.length > 0))
  const showCropRect = inputMode !== 'original_hand_image'

  function pointerToNorm(clientX: number, clientY: number) {
    const el = containerRef.current
    if (!el) return { x: 0, y: 0 }
    const rect = el.getBoundingClientRect()
    return {
      x: Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width))),
      y: Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height))),
    }
  }

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (inputMode !== 'manual_hand_crop') return
    e.currentTarget.setPointerCapture(e.pointerId)
    const pt = pointerToNorm(e.clientX, e.clientY)
    setDragging({ startX: pt.x, startY: pt.y })
    onChangeCrop({ x: pt.x, y: pt.y, w: 0.05, h: 0.05 })
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragging || inputMode !== 'manual_hand_crop') return
    const pt = pointerToNorm(e.clientX, e.clientY)
    const x = Math.min(dragging.startX, pt.x)
    const y = Math.min(dragging.startY, pt.y)
    const w = Math.max(0.06, Math.abs(pt.x - dragging.startX))
    const h = Math.max(0.06, Math.abs(pt.y - dragging.startY))
    onChangeCrop({
      x: Number(x.toFixed(3)),
      y: Number(y.toFixed(3)),
      w: Number(Math.min(1 - x, w).toFixed(3)),
      h: Number(Math.min(1 - y, h).toFixed(3)),
    })
  }

  function onPointerUp() {
    setDragging(null)
  }

  return (
    <div className="space-y-3">
      {/* Input Mode Selector */}
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Image analysis region mode">
        <button
          type="button"
          onClick={() => onChangeMode('original_hand_image')}
          className={cn(
            'min-h-[38px] rounded-control border px-3 text-xs font-semibold transition-colors',
            inputMode === 'original_hand_image'
              ? 'border-burgundy bg-burgundy text-white'
              : 'border-parchment-400 bg-white text-ink hover:bg-parchment-200',
          )}
        >
          Original Hand Image
        </button>
        <button
          type="button"
          disabled={!localization?.recommended_box}
          onClick={() => {
            onChangeMode('automatic_hand_crop')
            if (localization?.recommended_box) onChangeCrop(localization.recommended_box)
          }}
          className={cn(
            'min-h-[38px] rounded-control border px-3 text-xs font-semibold transition-colors disabled:opacity-45',
            inputMode === 'automatic_hand_crop'
              ? 'border-burgundy bg-burgundy text-white'
              : 'border-parchment-400 bg-white text-ink hover:bg-parchment-200',
          )}
        >
          Automatic Hand Crop
        </button>
        <button
          type="button"
          onClick={() => onChangeMode('manual_hand_crop')}
          className={cn(
            'inline-flex min-h-[38px] items-center gap-1 rounded-control border px-3 text-xs font-semibold transition-colors',
            inputMode === 'manual_hand_crop'
              ? 'border-burgundy bg-burgundy text-white'
              : 'border-parchment-400 bg-white text-ink hover:bg-parchment-200',
          )}
        >
          <Crop className="h-3.5 w-3.5" aria-hidden="true" /> Manual Hand Crop
        </button>
        {hasLandmarks && (
          <button
            type="button"
            onClick={() => setShowLandmarks((v) => !v)}
            className="ml-auto inline-flex min-h-[38px] items-center gap-1 rounded-control border border-parchment-400 bg-parchment-50 px-2.5 text-xs font-medium text-ink hover:bg-parchment-200"
          >
            {showLandmarks ? <EyeOff className="h-3.5 w-3.5" aria-hidden="true" /> : <Eye className="h-3.5 w-3.5" aria-hidden="true" />}
            {showLandmarks ? 'Hide Landmarks' : 'Show Landmarks'}
          </button>
        )}
      </div>

      {/* Multi-hand / region picker */}
      {localization && localization.hands.length > 1 && (
        <div className="flex flex-wrap items-center gap-2 rounded-control border border-parchment-300 bg-parchment-50 px-3 py-2 text-xs">
          <span className="font-semibold text-ink">Detected regions:</span>
          {localization.combined_box && (
            <button
              type="button"
              onClick={() => {
                onChangeMode('automatic_hand_crop')
                onSelectHand(null, localization.combined_box)
              }}
              className={cn(
                'rounded px-2.5 py-1 font-medium',
                selectedHandIndex === null && inputMode === 'automatic_hand_crop'
                  ? 'bg-burgundy text-white'
                  : 'border border-parchment-400 bg-white text-ink',
              )}
            >
              Both Hands Combined
            </button>
          )}
          {localization.hands.map((hand) => (
            <button
              key={hand.index}
              type="button"
              onClick={() => {
                onChangeMode('automatic_hand_crop')
                onSelectHand(hand.index, hand.box)
              }}
              className={cn(
                'rounded px-2.5 py-1 font-medium',
                selectedHandIndex === hand.index && inputMode === 'automatic_hand_crop'
                  ? 'bg-burgundy text-white'
                  : 'border border-parchment-400 bg-white text-ink',
              )}
            >
              Hand {hand.index + 1} ({hand.handedness})
            </button>
          ))}
        </div>
      )}

      {/* Interactive Image + SVG Overlay (inline-block matches exact rendered bitmap bounds for portrait & landscape photos) */}
      <div className="flex justify-center rounded-card border border-parchment-400 bg-ink/5 p-1">
        <div
          ref={containerRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          className={cn(
            'relative inline-block max-w-full overflow-hidden rounded select-none',
            inputMode === 'manual_hand_crop' && 'cursor-crosshair touch-none',
          )}
        >
          <img
            src={imageUrl}
            alt="Uploaded or captured mudra photograph"
            draggable={false}
            className="block max-h-[420px] w-auto max-w-full"
          />

          {/* Landmarks & Crop Box Overlay */}
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 h-full w-full"
            aria-hidden="true"
          >
            {/* Dimmed outside-crop mask for crystal-clear hand region preview */}
            {showCropRect && (
              <path
                fill="rgba(20, 14, 16, 0.36)"
                fillRule="evenodd"
                d={`M0,0 H100 V100 H0 Z M${cropBox.x * 100},${cropBox.y * 100} H${(cropBox.x + cropBox.w) * 100} V${(cropBox.y + cropBox.h) * 100} H${cropBox.x * 100} Z`}
              />
            )}

            {/* Optional accurate hand landmark visualization (never claims finger mistakes) */}
            {showLandmarks &&
              localization?.hands.map((hand) => (
                <g key={hand.index}>
                  {hand.landmarks.length >= 21 &&
                    HAND_CONNECTIONS.map(([a, b]) => (
                      <line
                        key={`${a}-${b}`}
                        x1={hand.landmarks[a].x * 100}
                        y1={hand.landmarks[a].y * 100}
                        x2={hand.landmarks[b].x * 100}
                        y2={hand.landmarks[b].y * 100}
                        stroke="#D4A373"
                        strokeWidth="0.5"
                        strokeOpacity="0.95"
                      />
                    ))}
                  {hand.landmarks.map((pt, idx) => (
                    <circle key={idx} cx={pt.x * 100} cy={pt.y * 100} r="0.85" fill="#6B1D2C" stroke="#FFFFFF" strokeWidth="0.25" />
                  ))}
                </g>
              ))}

            {/* Active Crop Rectangle with corner markers */}
            {showCropRect && (
              <>
                <rect
                  x={cropBox.x * 100}
                  y={cropBox.y * 100}
                  width={cropBox.w * 100}
                  height={cropBox.h * 100}
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="0.9"
                />
                <rect
                  x={cropBox.x * 100}
                  y={cropBox.y * 100}
                  width={cropBox.w * 100}
                  height={cropBox.h * 100}
                  fill="none"
                  stroke="#6B1D2C"
                  strokeWidth="0.6"
                  strokeDasharray={inputMode === 'manual_hand_crop' ? '2 1' : undefined}
                />
              </>
            )}
          </svg>
        </div>
      </div>

      {/* Accessible Manual Crop Controls (works with keyboard + screen readers + touch!) */}
      {inputMode === 'manual_hand_crop' && (
        <div className="space-y-3 rounded-control border border-burgundy/25 bg-burgundy-50/50 p-3.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold text-burgundy-dark">
              Manual Crop Active — Drag on the image or fine-tune sliders to frame one or both hands
            </p>
            <button
              type="button"
              onClick={() => onChangeCrop({ x: 0.15, y: 0.15, w: 0.7, h: 0.7 })}
              className="inline-flex items-center gap-1 rounded border border-parchment-400 bg-white px-2 py-1 text-xs font-medium text-ink hover:bg-parchment-200"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" /> Reset Box
            </button>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <label className="space-y-1">
              <span>Left ({Math.round(cropBox.x * 100)}%)</span>
              <input
                type="range"
                min={0}
                max={0.85}
                step={0.01}
                value={cropBox.x}
                onChange={(e) => {
                  const x = Number(e.target.value)
                  onChangeCrop({ ...cropBox, x, w: Math.min(cropBox.w, Number((1 - x).toFixed(2))) })
                }}
                className="w-full"
              />
            </label>
            <label className="space-y-1">
              <span>Top ({Math.round(cropBox.y * 100)}%)</span>
              <input
                type="range"
                min={0}
                max={0.85}
                step={0.01}
                value={cropBox.y}
                onChange={(e) => {
                  const y = Number(e.target.value)
                  onChangeCrop({ ...cropBox, y, h: Math.min(cropBox.h, Number((1 - y).toFixed(2))) })
                }}
                className="w-full"
              />
            </label>
            <label className="space-y-1">
              <span>Width ({Math.round(cropBox.w * 100)}%)</span>
              <input
                type="range"
                min={0.12}
                max={Number((1 - cropBox.x).toFixed(2))}
                step={0.01}
                value={cropBox.w}
                onChange={(e) => onChangeCrop({ ...cropBox, w: Number(e.target.value) })}
                className="w-full"
              />
            </label>
            <label className="space-y-1">
              <span>Height ({Math.round(cropBox.h * 100)}%)</span>
              <input
                type="range"
                min={0.12}
                max={Number((1 - cropBox.y).toFixed(2))}
                step={0.01}
                value={cropBox.h}
                onChange={(e) => onChangeCrop({ ...cropBox, h: Number(e.target.value) })}
                className="w-full"
              />
            </label>
          </div>
        </div>
      )}
    </div>
  )
}
