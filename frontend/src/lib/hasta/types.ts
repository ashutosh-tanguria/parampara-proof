export type FingerIdentifier = 'thumb' | 'index' | 'middle' | 'ring' | 'little' | 'wrist' | 'palm'

export type HandSide = 'right' | 'left'

export type CameraPresetId =
  | 'front'
  | 'threeQuarter'
  | 'side'
  | 'palm'
  | 'back'
  | 'doubleFront'
  | 'doubleTop'

export type PlaybackSpeed = 0.25 | 0.5 | 1 | 1.5

export type HastaLearningMode = 'learn' | 'follow_along' | 'test_yourself'

export interface FingerJointAngles {
  /** Base knuckle forward bend into palm (radians, -0.15 to 1.65) */
  mcpFlex: number
  /** Side-to-side spread; positive toward thumb/radial side, negative toward little/ulnar side (radians, -0.45 to 0.45) */
  mcpSpread: number
  /** Middle joint bend (radians, 0 to 1.85) */
  pipFlex: number
  /** Tip joint bend (radians, 0 to 1.45) */
  dipFlex: number
}

export interface ThumbJointAngles {
  /** Outward abduction angle away from index finger (radians, 0.05 to 1.15) */
  cmcAbduct: number
  /** Swings thumb forward across the palm for opposition (radians, -0.15 to 1.45) */
  cmcOpposition: number
  /** Forward palmar flexion at thumb base (radians, -0.25 to 1.05) */
  cmcFlex: number
  /** Middle thumb knuckle bend (radians, -0.1 to 1.25) */
  mcpFlex: number
  /** Distal thumb tip bend (radians, -0.1 to 1.35) */
  ipFlex: number
}

export interface SingleHandPose {
  /** World offset in studio units [x, y, z] */
  position: [number, number, number]
  /** Euler XYZ orientation in radians [rx, ry, rz] */
  rotation: [number, number, number]
  /** Subtle palm arch/cupping (0 = flat, 1 = deeply cupped) */
  palmCup: number
  thumb: ThumbJointAngles
  index: FingerJointAngles
  middle: FingerJointAngles
  ring: FingerJointAngles
  little: FingerJointAngles
}

export interface HandPoseDefinition {
  configuration: 'single_hand' | 'double_hand'
  right: SingleHandPose
  left?: SingleHandPose
}

export interface SourceReference {
  id: string
  title: string
  url: string
  attribution: string
}

export interface HastaStep {
  id: string
  title: string
  instruction: string
  highlightedFingers: FingerIdentifier[]
  /** Optional explicit hand emphasis for double-hand gestures */
  activeHands?: HandSide[]
  /** Optional fingertip pair to mark with a subtle gold contact indicator */
  contactIndicator?: {
    hand: HandSide
    fingers: ('thumb' | 'index' | 'middle' | 'ring' | 'little')[]
  }
  pose: HandPoseDefinition
  animationDurationMs: number
  selfChecks: string[]
  cameraPreset?: CameraPresetId
  sourceIds: string[]
}

export interface HastaDefinition {
  id: string
  slug: string
  modelLabel: string
  displayName: string
  sanskritTerm: string
  traditionalMeaning: string
  alternativeNames: string[]
  gestureType: 'single_hand' | 'double_hand' | 'unknown'
  description: string
  learningObjectives: string[]
  difficulty: 'beginner' | 'intermediate' | 'advanced'
  steps: HastaStep[]
  finalPose: HandPoseDefinition
  references: SourceReference[]
  animationStatus: 'available' | 'experimental' | 'pending_review'
  visualizationType: 'procedural_articulated' | 'rigged_glb' | 'text_reference_only'
  visualReviewStatus: 'reviewed_procedural' | 'pending_visual_review'
  reviewStatus: string
}

export interface HastaPathway {
  id: string
  title: string
  subtitle: string
  module_id: string
  difficulty: string
  gestures: string[]
}

export interface HastaProgressEntry {
  gesture_slug: string
  last_step_index: number
  completed_steps: number[]
  demo_completed: boolean
  follow_along_completed: boolean
  opened_count: number
  last_opened_at: string
  updated_at: string
}

export interface HastaOverviewPayload {
  animated_slugs: string[]
  animated_total: number
  catalog_total: number
  pathways: HastaPathway[]
  progress: Record<string, HastaProgressEntry>
  recent: (HastaProgressEntry & { display_name: string; model_label: string; gesture_type: string })[]
  completed_demos: string[]
  recommended_next: string
}

export interface LandmarkObservation {
  id: string
  label: string
  detail: string
  category: 'measured_geometry' | 'framing_check' | 'instructional_note'
  status: 'info' | 'attention' | 'ok'
}
