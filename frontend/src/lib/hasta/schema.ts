import type {
  FingerIdentifier,
  FingerJointAngles,
  HandPoseDefinition,
  HastaDefinition,
  SingleHandPose,
  ThumbJointAngles,
} from './types'

export const FINGER_LIMITS = {
  mcpFlex: [-0.2, 1.65] as const,
  mcpSpread: [-0.45, 0.45] as const,
  pipFlex: [-0.05, 1.85] as const,
  dipFlex: [-0.05, 1.45] as const,
}

export const THUMB_LIMITS = {
  cmcAbduct: [0.02, 1.15] as const,
  cmcOpposition: [-0.2, 1.55] as const,
  cmcFlex: [-0.25, 1.15] as const,
  mcpFlex: [-0.15, 1.3] as const,
  ipFlex: [-0.15, 1.4] as const,
}

export const VALID_FINGERS: ReadonlySet<FingerIdentifier> = new Set([
  'thumb',
  'index',
  'middle',
  'ring',
  'little',
  'wrist',
  'palm',
])

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  return Math.max(min, Math.min(max, value))
}

export function clampFingerAngles(a: FingerJointAngles): FingerJointAngles {
  return {
    mcpFlex: clamp(a.mcpFlex, FINGER_LIMITS.mcpFlex[0], FINGER_LIMITS.mcpFlex[1]),
    mcpSpread: clamp(a.mcpSpread, FINGER_LIMITS.mcpSpread[0], FINGER_LIMITS.mcpSpread[1]),
    pipFlex: clamp(a.pipFlex, FINGER_LIMITS.pipFlex[0], FINGER_LIMITS.pipFlex[1]),
    dipFlex: clamp(a.dipFlex, FINGER_LIMITS.dipFlex[0], FINGER_LIMITS.dipFlex[1]),
  }
}

export function clampThumbAngles(a: ThumbJointAngles): ThumbJointAngles {
  return {
    cmcAbduct: clamp(a.cmcAbduct, THUMB_LIMITS.cmcAbduct[0], THUMB_LIMITS.cmcAbduct[1]),
    cmcOpposition: clamp(a.cmcOpposition, THUMB_LIMITS.cmcOpposition[0], THUMB_LIMITS.cmcOpposition[1]),
    cmcFlex: clamp(a.cmcFlex, THUMB_LIMITS.cmcFlex[0], THUMB_LIMITS.cmcFlex[1]),
    mcpFlex: clamp(a.mcpFlex, THUMB_LIMITS.mcpFlex[0], THUMB_LIMITS.mcpFlex[1]),
    ipFlex: clamp(a.ipFlex, THUMB_LIMITS.ipFlex[0], THUMB_LIMITS.ipFlex[1]),
  }
}

export function createNeutralSingleHand(overrides: Partial<SingleHandPose> = {}): SingleHandPose {
  return {
    position: overrides.position ? [...overrides.position] : [0, -0.35, 0],
    rotation: overrides.rotation ? [...overrides.rotation] : [0, 0, 0],
    palmCup: clamp(overrides.palmCup ?? 0.05, 0, 1),
    thumb: clampThumbAngles({
      cmcAbduct: 0.42,
      cmcOpposition: 0.25,
      cmcFlex: 0.08,
      mcpFlex: 0.12,
      ipFlex: 0.08,
      ...overrides.thumb,
    }),
    index: clampFingerAngles({ mcpFlex: 0.08, mcpSpread: 0.06, pipFlex: 0.08, dipFlex: 0.05, ...overrides.index }),
    middle: clampFingerAngles({ mcpFlex: 0.08, mcpSpread: 0.0, pipFlex: 0.08, dipFlex: 0.05, ...overrides.middle }),
    ring: clampFingerAngles({ mcpFlex: 0.09, mcpSpread: -0.05, pipFlex: 0.09, dipFlex: 0.06, ...overrides.ring }),
    little: clampFingerAngles({ mcpFlex: 0.11, mcpSpread: -0.1, pipFlex: 0.1, dipFlex: 0.06, ...overrides.little }),
  }
}

export function createNeutralPose(configuration: 'single_hand' | 'double_hand' = 'single_hand'): HandPoseDefinition {
  if (configuration === 'double_hand') {
    return {
      configuration: 'double_hand',
      right: createNeutralSingleHand({ position: [0.85, -0.35, 0], rotation: [0, -0.12, 0] }),
      left: createNeutralSingleHand({ position: [-0.85, -0.35, 0], rotation: [0, 0.12, 0] }),
    }
  }
  return {
    configuration: 'single_hand',
    right: createNeutralSingleHand(),
  }
}

export function cloneSingleHandPose(p: SingleHandPose): SingleHandPose {
  return {
    position: [p.position[0], p.position[1], p.position[2]],
    rotation: [p.rotation[0], p.rotation[1], p.rotation[2]],
    palmCup: p.palmCup,
    thumb: { ...p.thumb },
    index: { ...p.index },
    middle: { ...p.middle },
    ring: { ...p.ring },
    little: { ...p.little },
  }
}

export function cloneHandPose(p: HandPoseDefinition): HandPoseDefinition {
  return {
    configuration: p.configuration,
    right: cloneSingleHandPose(p.right),
    left: p.left ? cloneSingleHandPose(p.left) : undefined,
  }
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function lerpFinger(a: FingerJointAngles, b: FingerJointAngles, t: number): FingerJointAngles {
  return {
    mcpFlex: lerp(a.mcpFlex, b.mcpFlex, t),
    mcpSpread: lerp(a.mcpSpread, b.mcpSpread, t),
    pipFlex: lerp(a.pipFlex, b.pipFlex, t),
    dipFlex: lerp(a.dipFlex, b.dipFlex, t),
  }
}

function lerpThumb(a: ThumbJointAngles, b: ThumbJointAngles, t: number): ThumbJointAngles {
  return {
    cmcAbduct: lerp(a.cmcAbduct, b.cmcAbduct, t),
    cmcOpposition: lerp(a.cmcOpposition, b.cmcOpposition, t),
    cmcFlex: lerp(a.cmcFlex, b.cmcFlex, t),
    mcpFlex: lerp(a.mcpFlex, b.mcpFlex, t),
    ipFlex: lerp(a.ipFlex, b.ipFlex, t),
  }
}

export function interpolateSingleHandPose(a: SingleHandPose, b: SingleHandPose, t: number): SingleHandPose {
  const k = clamp(t, 0, 1)
  return {
    position: [
      lerp(a.position[0], b.position[0], k),
      lerp(a.position[1], b.position[1], k),
      lerp(a.position[2], b.position[2], k),
    ],
    rotation: [
      lerp(a.rotation[0], b.rotation[0], k),
      lerp(a.rotation[1], b.rotation[1], k),
      lerp(a.rotation[2], b.rotation[2], k),
    ],
    palmCup: lerp(a.palmCup, b.palmCup, k),
    thumb: lerpThumb(a.thumb, b.thumb, k),
    index: lerpFinger(a.index, b.index, k),
    middle: lerpFinger(a.middle, b.middle, k),
    ring: lerpFinger(a.ring, b.ring, k),
    little: lerpFinger(a.little, b.little, k),
  }
}

export function interpolateHandPose(a: HandPoseDefinition, b: HandPoseDefinition, t: number): HandPoseDefinition {
  const k = clamp(t, 0, 1)
  const right = interpolateSingleHandPose(a.right, b.right, k)
  if (b.configuration === 'double_hand' && b.left) {
    const startLeft = a.left ?? createNeutralSingleHand({ position: [-0.85, -0.35, 0] })
    return {
      configuration: 'double_hand',
      right,
      left: interpolateSingleHandPose(startLeft, b.left, k),
    }
  }
  return { configuration: 'single_hand', right }
}

export interface ValidationResult {
  valid: boolean
  errors: string[]
}

function validateFinger(name: string, f: FingerJointAngles | undefined, errors: string[]) {
  if (!f) {
    errors.push(`Missing ${name} joint angles`)
    return
  }
  const checks: [keyof FingerJointAngles, readonly [number, number]][] = [
    ['mcpFlex', FINGER_LIMITS.mcpFlex],
    ['mcpSpread', FINGER_LIMITS.mcpSpread],
    ['pipFlex', FINGER_LIMITS.pipFlex],
    ['dipFlex', FINGER_LIMITS.dipFlex],
  ]
  for (const [k, [lo, hi]] of checks) {
    const v = f[k]
    if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi) {
      errors.push(`${name}.${k} out of anatomical range [${lo}, ${hi}]: ${v}`)
    }
  }
}

function validateThumb(t: ThumbJointAngles | undefined, errors: string[]) {
  if (!t) {
    errors.push('Missing thumb joint angles')
    return
  }
  const checks: [keyof ThumbJointAngles, readonly [number, number]][] = [
    ['cmcAbduct', THUMB_LIMITS.cmcAbduct],
    ['cmcOpposition', THUMB_LIMITS.cmcOpposition],
    ['cmcFlex', THUMB_LIMITS.cmcFlex],
    ['mcpFlex', THUMB_LIMITS.mcpFlex],
    ['ipFlex', THUMB_LIMITS.ipFlex],
  ]
  for (const [k, [lo, hi]] of checks) {
    const v = t[k]
    if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi) {
      errors.push(`thumb.${k} out of anatomical range [${lo}, ${hi}]: ${v}`)
    }
  }
}

export function validateSingleHandPose(hand: SingleHandPose | undefined, label: string, errors: string[]) {
  if (!hand) {
    errors.push(`Missing ${label} hand pose`)
    return
  }
  if (!Array.isArray(hand.position) || hand.position.length !== 3 || !hand.position.every(Number.isFinite)) {
    errors.push(`${label}.position must be 3 finite numbers`)
  }
  if (!Array.isArray(hand.rotation) || hand.rotation.length !== 3 || !hand.rotation.every(Number.isFinite)) {
    errors.push(`${label}.rotation must be 3 finite numbers`)
  }
  if (typeof hand.palmCup !== 'number' || !Number.isFinite(hand.palmCup) || hand.palmCup < 0 || hand.palmCup > 1) {
    errors.push(`${label}.palmCup must be in [0, 1]`)
  }
  validateThumb(hand.thumb, errors)
  validateFinger(`${label}.index`, hand.index, errors)
  validateFinger(`${label}.middle`, hand.middle, errors)
  validateFinger(`${label}.ring`, hand.ring, errors)
  validateFinger(`${label}.little`, hand.little, errors)
}

export function validateHandPose(pose: HandPoseDefinition | undefined): ValidationResult {
  const errors: string[] = []
  if (!pose) return { valid: false, errors: ['Pose definition is undefined'] }
  if (pose.configuration !== 'single_hand' && pose.configuration !== 'double_hand') {
    errors.push(`Invalid configuration: ${String(pose.configuration)}`)
  }
  validateSingleHandPose(pose.right, 'right', errors)
  if (pose.configuration === 'double_hand') {
    validateSingleHandPose(pose.left, 'left', errors)
  }
  return { valid: errors.length === 0, errors }
}

export function validateHastaDefinition(def: HastaDefinition): ValidationResult {
  const errors: string[] = []
  if (!def.id || !def.slug || !def.modelLabel || !def.displayName) {
    errors.push('Missing required identity fields (id, slug, modelLabel, displayName)')
  }
  if (!def.references || def.references.length === 0) {
    errors.push(`${def.slug}: must include at least one source reference`)
  }
  const refIds = new Set(def.references.map((r) => r.id))
  if (def.animationStatus === 'available') {
    if (!def.steps || def.steps.length < 2) {
      errors.push(`${def.slug}: animated gestures must define at least 2 construction steps`)
    }
    const finalRes = validateHandPose(def.finalPose)
    if (!finalRes.valid) {
      errors.push(...finalRes.errors.map((e) => `${def.slug}.finalPose: ${e}`))
    }
    const stepIds = new Set<string>()
    for (const step of def.steps) {
      if (!step.id || stepIds.has(step.id)) {
        errors.push(`${def.slug}: duplicate or empty step id '${step.id}'`)
      }
      stepIds.add(step.id)
      if (!step.title || !step.instruction) {
        errors.push(`${def.slug}.${step.id}: missing title or instruction`)
      }
      if (!Number.isFinite(step.animationDurationMs) || step.animationDurationMs < 100 || step.animationDurationMs > 10000) {
        errors.push(`${def.slug}.${step.id}: invalid animationDurationMs`)
      }
      for (const f of step.highlightedFingers) {
        if (!VALID_FINGERS.has(f)) {
          errors.push(`${def.slug}.${step.id}: invalid finger identifier '${f}'`)
        }
      }
      if (!step.sourceIds.length || !step.sourceIds.every((id) => refIds.has(id))) {
        errors.push(`${def.slug}.${step.id}: sourceIds must reference declared references`)
      }
      const poseRes = validateHandPose(step.pose)
      if (!poseRes.valid) {
        errors.push(...poseRes.errors.map((e) => `${def.slug}.${step.id}: ${e}`))
      }
      if (def.gestureType === 'double_hand' && step.pose.configuration !== 'double_hand') {
        errors.push(`${def.slug}.${step.id}: double_hand gesture must use double_hand pose configuration`)
      }
    }
  }
  return { valid: errors.length === 0, errors }
}
