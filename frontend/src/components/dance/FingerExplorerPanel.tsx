import { RotateCcw, Sliders } from 'lucide-react'
import { cloneHandPose, createNeutralPose } from '../../lib/hasta/schema'
import type { HandPoseDefinition } from '../../lib/hasta/types'

/**
 * Optional bounded anatomical Finger Explorer for understanding hand articulation.
 * Clearly separated from sourced traditional mudra poses.
 */
export function FingerExplorerPanel({
  pose,
  onChangePose,
  onSnapToGesture,
}: {
  pose: HandPoseDefinition
  onChangePose: (next: HandPoseDefinition) => void
  onSnapToGesture: () => void
}) {
  const right = pose.right

  function setFingerCurl(finger: 'index' | 'middle' | 'ring' | 'little', amount: number) {
    const next = cloneHandPose(pose)
    next.right[finger] = {
      ...next.right[finger],
      mcpFlex: amount * 1.48,
      pipFlex: amount * 1.62,
      dipFlex: amount * 1.15,
    }
    onChangePose(next)
  }

  function setFingerSpread(amount: number) {
    const next = cloneHandPose(pose)
    next.right.index.mcpSpread = amount * 0.28
    next.right.middle.mcpSpread = amount * 0.04
    next.right.ring.mcpSpread = -amount * 0.16
    next.right.little.mcpSpread = -amount * 0.34
    onChangePose(next)
  }

  function setThumbOpposition(amount: number) {
    const next = cloneHandPose(pose)
    next.right.thumb = {
      ...next.right.thumb,
      cmcOpposition: 0.1 + amount * 1.25,
      cmcFlex: amount * 0.52,
      mcpFlex: amount * 0.45,
    }
    onChangePose(next)
  }

  function setWristYaw(yaw: number) {
    const next = cloneHandPose(pose)
    next.right.rotation[1] = yaw
    onChangePose(next)
  }

  const fingerSliders: { key: 'index' | 'middle' | 'ring' | 'little'; label: string }[] = [
    { key: 'index', label: 'Index bend' },
    { key: 'middle', label: 'Middle bend' },
    { key: 'ring', label: 'Ring bend' },
    { key: 'little', label: 'Little bend' },
  ]

  return (
    <section
      aria-label="Free Finger Articulation Explorer"
      className="rounded-card border border-ochre bg-ochre-50/60 p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-burgundy-dark">
          <Sliders className="h-3.5 w-3.5" aria-hidden="true" /> Free Articulation Explorer
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onChangePose(createNeutralPose(pose.configuration))}
            className="inline-flex min-h-[32px] items-center gap-1 rounded-control border border-parchment-400 bg-white px-2.5 text-xs font-semibold text-ink hover:bg-parchment-200"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" /> Neutral
          </button>
          <button
            type="button"
            onClick={onSnapToGesture}
            className="min-h-[32px] rounded-control bg-burgundy px-3 text-xs font-semibold text-white hover:bg-burgundy-dark"
          >
            Snap to Mudra Pose
          </button>
        </div>
      </div>

      <p className="text-xs leading-5 text-muted">
        Explore bounded finger flexion, thumb opposition, spread, and wrist rotation. Manual poses here are for
        anatomical exploration and are <strong className="text-ink">not validated traditional mudras</strong>.
      </p>

      <div className="grid gap-3 sm:grid-cols-2">
        {fingerSliders.map((f) => {
          const val = Math.min(1, Math.max(0, right[f.key].mcpFlex / 1.48))
          return (
            <label key={f.key} className="block text-xs font-medium text-ink">
              <span className="flex justify-between">
                <span>{f.label}</span>
                <span className="text-muted">{Math.round(val * 100)}%</span>
              </span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={val}
                onChange={(e) => setFingerCurl(f.key, Number(e.target.value))}
                className="mt-1 w-full accent-burgundy"
              />
            </label>
          )
        })}

        <label className="block text-xs font-medium text-ink">
          <span className="flex justify-between">
            <span>Thumb opposition</span>
            <span className="text-muted">{Math.round(Math.min(1, Math.max(0, (right.thumb.cmcOpposition - 0.1) / 1.25)) * 100)}%</span>
          </span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={Math.min(1, Math.max(0, (right.thumb.cmcOpposition - 0.1) / 1.25))}
            onChange={(e) => setThumbOpposition(Number(e.target.value))}
            className="mt-1 w-full accent-burgundy"
          />
        </label>

        <label className="block text-xs font-medium text-ink">
          <span className="flex justify-between">
            <span>Finger spread</span>
            <span className="text-muted">{Math.round(Math.min(1, Math.max(0, right.index.mcpSpread / 0.28)) * 100)}%</span>
          </span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={Math.min(1, Math.max(0, right.index.mcpSpread / 0.28))}
            onChange={(e) => setFingerSpread(Number(e.target.value))}
            className="mt-1 w-full accent-burgundy"
          />
        </label>

        <label className="block text-xs font-medium text-ink sm:col-span-2">
          <span className="flex justify-between">
            <span>Wrist rotation</span>
            <span className="text-muted">{Math.round((right.rotation[1] * 180) / Math.PI)}°</span>
          </span>
          <input
            type="range"
            min={-1.57}
            max={1.57}
            step={0.04}
            value={right.rotation[1]}
            onChange={(e) => setWristYaw(Number(e.target.value))}
            className="mt-1 w-full accent-burgundy"
          />
        </label>
      </div>
    </section>
  )
}
