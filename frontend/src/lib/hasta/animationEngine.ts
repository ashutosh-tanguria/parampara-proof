import type { HandPoseDefinition, HastaDefinition, HastaStep, PlaybackSpeed } from './types'
import { cloneHandPose, createNeutralPose, interpolateHandPose } from './schema'

export interface AnimationSnapshot {
  gestureSlug: string | null
  stepIndex: number
  stepCount: number
  isPlaying: boolean
  autoplay: boolean
  speed: PlaybackSpeed
  reducedMotion: boolean
  /** 0..1 progress within the active step transition */
  stepProgress: number
  /** 0..1 progress across the full sequence */
  overallProgress: number
  currentPose: HandPoseDefinition
  currentStep: HastaStep | null
}

type Listener = (snapshot: AnimationSnapshot) => void

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

/**
 * Pure, framework-agnostic animation controller for Hasta Studio.
 * Supports step-by-step progression, play/pause/resume, replay step, replay full gesture,
 * timeline seeking, playback speeds (0.25x..1.5x), reduced-motion instant transitions,
 * and clean cancellation when switching gestures.
 */
export class HastaAnimationEngine {
  private definition: HastaDefinition | null = null
  private stepIndex = 0
  private isPlaying = false
  private autoplay = false
  private speed: PlaybackSpeed = 1
  private reducedMotion = false
  private stepProgress = 1
  private fromPose: HandPoseDefinition = createNeutralPose('single_hand')
  private toPose: HandPoseDefinition = createNeutralPose('single_hand')
  private currentPose: HandPoseDefinition = createNeutralPose('single_hand')
  private listeners = new Set<Listener>()
  private stepCompleteHoldMs = 0

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener)
    listener(this.getSnapshot())
    return () => {
      this.listeners.delete(listener)
    }
  }

  private emit(): void {
    const snap = this.getSnapshot()
    for (const l of this.listeners) l(snap)
  }

  public getSnapshot(): AnimationSnapshot {
    const count = this.definition?.steps.length ?? 0
    const step = count > 0 ? this.definition!.steps[this.stepIndex] ?? null : null
    const overall = count <= 1 ? this.stepProgress : (this.stepIndex + this.stepProgress) / count
    return {
      gestureSlug: this.definition?.slug ?? null,
      stepIndex: this.stepIndex,
      stepCount: count,
      isPlaying: this.isPlaying,
      autoplay: this.autoplay,
      speed: this.speed,
      reducedMotion: this.reducedMotion,
      stepProgress: this.stepProgress,
      overallProgress: Math.max(0, Math.min(1, overall)),
      currentPose: this.currentPose,
      currentStep: step,
    }
  }

  public loadGesture(def: HastaDefinition | null, initialStepIndex = 0): void {
    // Cancel any running animation immediately on gesture switch
    this.isPlaying = false
    this.stepCompleteHoldMs = 0
    this.definition = def
    if (!def || def.steps.length === 0) {
      this.stepIndex = 0
      this.stepProgress = 1
      const neutral = createNeutralPose(def?.gestureType === 'double_hand' ? 'double_hand' : 'single_hand')
      this.fromPose = cloneHandPose(neutral)
      this.toPose = cloneHandPose(neutral)
      this.currentPose = cloneHandPose(neutral)
      this.emit()
      return
    }
    const clampedIndex = Math.max(0, Math.min(def.steps.length - 1, initialStepIndex))
    this.stepIndex = clampedIndex
    const targetStep = def.steps[clampedIndex]
    const prevPose =
      clampedIndex > 0
        ? def.steps[clampedIndex - 1].pose
        : createNeutralPose(targetStep.pose.configuration)
    this.fromPose = cloneHandPose(prevPose)
    this.toPose = cloneHandPose(targetStep.pose)
    if (this.reducedMotion) {
      this.stepProgress = 1
      this.currentPose = cloneHandPose(targetStep.pose)
      this.isPlaying = false
    } else {
      this.stepProgress = 0
      this.currentPose = cloneHandPose(prevPose)
      this.isPlaying = true
    }
    this.emit()
  }

  public setReducedMotion(enabled: boolean): void {
    this.reducedMotion = enabled
    if (enabled && this.definition && this.definition.steps[this.stepIndex]) {
      this.stepProgress = 1
      this.isPlaying = false
      this.currentPose = cloneHandPose(this.definition.steps[this.stepIndex].pose)
    }
    this.emit()
  }

  public setSpeed(speed: PlaybackSpeed): void {
    this.speed = speed
    this.emit()
  }

  public setAutoplay(enabled: boolean): void {
    this.autoplay = enabled
    this.emit()
  }

  public goToStep(index: number, opts: { animate?: boolean } = {}): void {
    if (!this.definition || this.definition.steps.length === 0) return
    const nextIdx = Math.max(0, Math.min(this.definition.steps.length - 1, index))
    const targetStep = this.definition.steps[nextIdx]
    const animate = (opts.animate ?? true) && !this.reducedMotion
    this.stepCompleteHoldMs = 0
    this.stepIndex = nextIdx
    this.fromPose = cloneHandPose(this.currentPose)
    this.toPose = cloneHandPose(targetStep.pose)
    if (animate) {
      this.stepProgress = 0
      this.isPlaying = true
    } else {
      this.stepProgress = 1
      this.currentPose = cloneHandPose(targetStep.pose)
      this.isPlaying = false
    }
    this.emit()
  }

  public nextStep(): void {
    if (!this.definition || this.definition.steps.length === 0) return
    if (this.stepIndex < this.definition.steps.length - 1) {
      this.goToStep(this.stepIndex + 1, { animate: true })
    }
  }

  public previousStep(): void {
    if (!this.definition || this.definition.steps.length === 0) return
    if (this.stepIndex > 0) {
      this.goToStep(this.stepIndex - 1, { animate: true })
    }
  }

  public play(): void {
    if (!this.definition || this.definition.steps.length === 0) return
    if (this.reducedMotion) {
      this.stepProgress = 1
      this.currentPose = cloneHandPose(this.definition.steps[this.stepIndex].pose)
      this.isPlaying = false
      this.emit()
      return
    }
    if (this.stepProgress >= 1) {
      // If at end of last step, replay from beginning; otherwise advance to next step
      if (this.stepIndex >= this.definition.steps.length - 1) {
        this.replayFullGesture()
        return
      }
      this.autoplay = true
      this.goToStep(this.stepIndex + 1, { animate: true })
      return
    }
    this.isPlaying = true
    this.emit()
  }

  public pause(): void {
    this.isPlaying = false
    this.emit()
  }

  public togglePlayPause(): void {
    if (this.isPlaying) this.pause()
    else this.play()
  }

  public replayCurrentStep(): void {
    if (!this.definition || this.definition.steps.length === 0) return
    const targetStep = this.definition.steps[this.stepIndex]
    const prevPose =
      this.stepIndex > 0
        ? this.definition.steps[this.stepIndex - 1].pose
        : createNeutralPose(targetStep.pose.configuration)
    this.stepCompleteHoldMs = 0
    this.fromPose = cloneHandPose(prevPose)
    this.toPose = cloneHandPose(targetStep.pose)
    if (this.reducedMotion) {
      this.stepProgress = 1
      this.currentPose = cloneHandPose(targetStep.pose)
      this.isPlaying = false
    } else {
      this.stepProgress = 0
      this.currentPose = cloneHandPose(prevPose)
      this.isPlaying = true
    }
    this.emit()
  }

  public replayFullGesture(): void {
    if (!this.definition || this.definition.steps.length === 0) return
    this.autoplay = !this.reducedMotion
    this.stepIndex = 0
    this.stepCompleteHoldMs = 0
    const first = this.definition.steps[0]
    const neutral = createNeutralPose(first.pose.configuration)
    this.fromPose = cloneHandPose(neutral)
    this.toPose = cloneHandPose(first.pose)
    if (this.reducedMotion) {
      this.stepProgress = 1
      this.currentPose = cloneHandPose(first.pose)
      this.isPlaying = false
    } else {
      this.stepProgress = 0
      this.currentPose = cloneHandPose(neutral)
      this.isPlaying = true
    }
    this.emit()
  }

  public reset(): void {
    this.autoplay = false
    this.isPlaying = false
    this.stepCompleteHoldMs = 0
    if (!this.definition || this.definition.steps.length === 0) return
    this.stepIndex = 0
    const first = this.definition.steps[0]
    this.fromPose = cloneHandPose(first.pose)
    this.toPose = cloneHandPose(first.pose)
    this.currentPose = cloneHandPose(first.pose)
    this.stepProgress = 1
    this.emit()
  }

  /** Seeks continuously along the entire gesture timeline (0..1). */
  public seekTimeline(overallProgress: number): void {
    if (!this.definition || this.definition.steps.length === 0) return
    const clamped = Math.max(0, Math.min(1, overallProgress))
    const count = this.definition.steps.length
    const scaled = clamped * count
    const idx = Math.min(count - 1, Math.floor(scaled))
    const localT = idx === count - 1 && clamped >= 1 ? 1 : scaled - idx
    const targetStep = this.definition.steps[idx]
    const prevPose =
      idx > 0
        ? this.definition.steps[idx - 1].pose
        : createNeutralPose(targetStep.pose.configuration)
    this.isPlaying = false
    this.stepCompleteHoldMs = 0
    this.stepIndex = idx
    this.stepProgress = localT
    this.fromPose = cloneHandPose(prevPose)
    this.toPose = cloneHandPose(targetStep.pose)
    this.currentPose = interpolateHandPose(this.fromPose, this.toPose, easeInOutCubic(localT))
    this.emit()
  }

  /** Overrides the live pose directly (used by Free Finger Explorer). */
  public setManualPose(pose: HandPoseDefinition): void {
    this.isPlaying = false
    this.currentPose = cloneHandPose(pose)
    this.emit()
  }

  /**
   * Advances the active animation by deltaMs.
   * Returns true if the 3D scene needs to re-render this frame.
   */
  public tick(deltaMs: number): boolean {
    if (!this.isPlaying || !this.definition || this.definition.steps.length === 0) {
      return false
    }
    const step = this.definition.steps[this.stepIndex]
    if (!step) {
      this.isPlaying = false
      return false
    }

    // Brief natural pause between steps during autoplay so learners can read the pose
    if (this.stepProgress >= 1) {
      if (this.autoplay && this.stepIndex < this.definition.steps.length - 1) {
        this.stepCompleteHoldMs += deltaMs * this.speed
        if (this.stepCompleteHoldMs >= 550) {
          this.stepCompleteHoldMs = 0
          this.goToStep(this.stepIndex + 1, { animate: true })
          return true
        }
        return false
      }
      this.isPlaying = false
      this.emit()
      return false
    }

    const duration = Math.max(120, step.animationDurationMs)
    const nextProgress = Math.min(1, this.stepProgress + (deltaMs * this.speed) / duration)
    this.stepProgress = nextProgress
    this.currentPose = interpolateHandPose(this.fromPose, this.toPose, easeInOutCubic(nextProgress))

    if (nextProgress >= 1) {
      if (!this.autoplay || this.stepIndex >= this.definition.steps.length - 1) {
        this.isPlaying = false
      }
    }
    this.emit()
    return true
  }
}
