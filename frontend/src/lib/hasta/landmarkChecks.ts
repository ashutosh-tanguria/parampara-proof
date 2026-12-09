import type { DetectedHand, LocalizationResponse } from '../mudra'
import type { LandmarkObservation } from './types'

function dist(a: { x: number; y: number }, b: { x: number; y: number }): number {
  const dx = a.x - b.x
  const dy = a.y - b.y
  return Math.hypot(dx, dy)
}

/**
 * Computes transparent, strictly descriptive geometric observations from MediaPipe's
 * 21 normalized hand landmarks (0=wrist, 4=thumb tip, 8=index tip, 12=middle tip,
 * 16=ring tip, 20=little tip).
 *
 * Explicitly avoids fixed pass/fail thresholds, fake finger correctness scores,
 * or automated mastery claims.
 */
export function buildLandmarkObservations(
  localization: LocalizationResponse | null,
  expectedGestureType: 'single_hand' | 'double_hand' | 'unknown',
  gestureSlug?: string,
): LandmarkObservation[] {
  if (!localization) return []
  const obs: LandmarkObservation[] = []

  if (!localization.detector_available) {
    obs.push({
      id: 'detector-unavailable',
      label: 'Landmark detector unavailable',
      detail: 'MediaPipe hand localization is unavailable; use visual comparison and manual cropping.',
      category: 'framing_check',
      status: 'info',
    })
    return obs
  }

  // 1. Hand count observation
  const count = localization.hands_detected
  if (expectedGestureType === 'double_hand') {
    obs.push({
      id: 'hand-count',
      label: `Detected hands: ${count}`,
      detail:
        count >= 2
          ? 'Both hands are visible to the localizer and grouped inside one combined crop.'
          : count === 1
            ? 'Only one hand was detected; for double-hand gestures, ensure both hands stay clearly visible in frame.'
            : 'No hand landmarks were detected; step closer with even front lighting or draw a manual crop.',
      category: 'framing_check',
      status: count >= 2 ? 'ok' : 'attention',
    })
  } else {
    obs.push({
      id: 'hand-count',
      label: `Detected hands: ${count}`,
      detail:
        count >= 1
          ? `${count} hand${count > 1 ? 's' : ''} localized (${localization.framing.replace(/_/g, ' ')} framing).`
          : 'No hand landmarks were detected; try brighter front lighting or draw a manual crop.',
      category: 'framing_check',
      status: count >= 1 ? 'ok' : 'attention',
    })
  }

  // 2. Fingertip clipping & palm-scale normalized landmark distances
  const primary: DetectedHand | undefined = localization.hands[0]
  if (primary) {
    if (primary.clipped_edges.length > 0) {
      obs.push({
        id: 'clipped-edges',
        label: 'Frame edge proximity',
        detail: `Hand touches ${primary.clipped_edges.join(', ')} edge(s); pull back slightly so all fingertips stay inside the frame.`,
        category: 'framing_check',
        status: 'attention',
      })
    } else {
      obs.push({
        id: 'framing-clear',
        label: 'Fingertips inside frame',
        detail: 'Detected hand region sits cleanly inside the capture boundaries without edge clipping.',
        category: 'framing_check',
        status: 'ok',
      })
    }

    const lm = primary.landmarks
    if (lm && lm.length >= 21) {
      // Normalize distances by wrist-to-middle-MCP palm scale (landmark 0 to 9) for scale invariance
      const palmScale = Math.max(0.02, dist(lm[0], lm[9]))
      const thumbToIndex = dist(lm[4], lm[8]) / palmScale
      const thumbToRing = dist(lm[4], lm[16]) / palmScale
      const indexExt = dist(lm[0], lm[8]) / palmScale
      const ringExt = dist(lm[0], lm[16]) / palmScale
      const littleExt = dist(lm[0], lm[20]) / palmScale

      if (gestureSlug === 'mayura') {
        obs.push({
          id: 'thumb-ring-distance',
          label: 'Thumb-tip to ring-tip spacing (measured, camera-angle dependent)',
          detail: `Normalized distance ≈ ${thumbToRing.toFixed(2)}× palm length (smaller values indicate closer projected proximity in 2D).`,
          category: 'measured_geometry',
          status: 'info',
        })
      } else if (gestureSlug === 'hamsasyam') {
        obs.push({
          id: 'thumb-index-distance',
          label: 'Thumb-tip to index-tip spacing (measured, camera-angle dependent)',
          detail: `Normalized distance ≈ ${thumbToIndex.toFixed(2)}× palm length (projected 2D camera view).`,
          category: 'measured_geometry',
          status: 'info',
        })
      } else {
        obs.push({
          id: 'finger-extension-summary',
          label: 'Approximate finger reach (measured, camera-angle dependent)',
          detail: `Wrist-to-tip ratios — Index: ${indexExt.toFixed(2)}×, Ring: ${ringExt.toFixed(2)}×, Little: ${littleExt.toFixed(2)}× palm length.`,
          category: 'measured_geometry',
          status: 'info',
        })
      }
    }
  }

  obs.push({
    id: 'observation-scope',
    label: 'Self-check note',
    detail:
      'Landmark measurements reflect 2D camera projection and are experimental visual aids—never an automated correctness grade.',
    category: 'instructional_note',
    status: 'info',
  })

  return obs
}
