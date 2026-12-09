import * as THREE from 'three'
import type {
  FingerIdentifier,
  FingerJointAngles,
  HandPoseDefinition,
  HandSide,
  SingleHandPose,
  ThumbJointAngles,
} from './types'
import { clamp, clampFingerAngles, clampThumbAngles, createNeutralPose } from './schema'

type FourFingerName = 'index' | 'middle' | 'ring' | 'little'
type FiveFingerName = 'thumb' | FourFingerName

export interface ArticulatedFingerRig {
  name: FourFingerName
  mcp: THREE.Group
  pip: THREE.Group
  dip: THREE.Group
  tipAnchor: THREE.Object3D
  materials: THREE.MeshStandardMaterial[]
  jointRings: THREE.Mesh[]
  tipRing: THREE.Mesh
}

export interface ArticulatedThumbRig {
  cmcYaw: THREE.Group
  cmcAbduct: THREE.Group
  cmcFlex: THREE.Group
  mcp: THREE.Group
  ip: THREE.Group
  tipAnchor: THREE.Object3D
  materials: THREE.MeshStandardMaterial[]
  jointRings: THREE.Mesh[]
  tipRing: THREE.Mesh
}

export interface ArticulatedHandModel {
  side: HandSide
  root: THREE.Group
  wristPivot: THREE.Group
  palmCenterAnchor: THREE.Object3D
  palmMaterials: THREE.MeshStandardMaterial[]
  radialArchGroup: THREE.Group
  ulnarArchGroup: THREE.Group
  thumb: ArticulatedThumbRig
  fingers: Record<FourFingerName, ArticulatedFingerRig>
  dispose: () => void
}

/**
 * Bone-mapping adapter contract so a future licensed rigged GLB hand asset
 * (e.g. WebXR / Blender / Mixamo hand skeleton) can plug into HandRigController
 * without assuming zero neutral rotations or fixed bone naming conventions.
 */
export interface GlbBoneMap {
  wrist: string
  thumb: [string, string, string]
  index: [string, string, string]
  middle: [string, string, string]
  ring: [string, string, string]
  little: [string, string, string]
}

export const STANDARD_WEBXR_BONE_MAP: GlbBoneMap = {
  wrist: 'wrist',
  thumb: ['thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal'],
  index: ['index-finger-phalanx-proximal', 'index-finger-phalanx-intermediate', 'index-finger-phalanx-distal'],
  middle: ['middle-finger-phalanx-proximal', 'middle-finger-phalanx-intermediate', 'middle-finger-phalanx-distal'],
  ring: ['ring-finger-phalanx-proximal', 'ring-finger-phalanx-intermediate', 'ring-finger-phalanx-distal'],
  little: ['pinky-finger-phalanx-proximal', 'pinky-finger-phalanx-intermediate', 'pinky-finger-phalanx-distal'],
}

export interface GlbBoneAdapter {
  valid: boolean
  missingBones: string[]
  neutralQuaternions: Map<string, THREE.Quaternion>
  applyPose: (pose: SingleHandPose) => void
}

/** Inspects an actual Three.js Skeleton and captures bind-pose neutral quaternions before rotating. */
export function createGlbBoneAdapter(
  skeleton: THREE.Skeleton,
  boneMap: GlbBoneMap = STANDARD_WEBXR_BONE_MAP,
  side: HandSide = 'right',
): GlbBoneAdapter {
  const byName = new Map<string, THREE.Bone>()
  for (const b of skeleton.bones) byName.set(b.name, b)

  const required = [
    boneMap.wrist,
    ...boneMap.thumb,
    ...boneMap.index,
    ...boneMap.middle,
    ...boneMap.ring,
    ...boneMap.little,
  ]
  const missingBones = required.filter((n) => !byName.has(n))
  const neutralQuaternions = new Map<string, THREE.Quaternion>()
  for (const n of required) {
    const bone = byName.get(n)
    if (bone) neutralQuaternions.set(n, bone.quaternion.clone())
  }

  const sideSign = side === 'right' ? 1 : -1
  const deltaQ = new THREE.Quaternion()
  const deltaE = new THREE.Euler()

  function rotateFromNeutral(name: string, rx: number, ry: number, rz: number) {
    const bone = byName.get(name)
    const neutral = neutralQuaternions.get(name)
    if (!bone || !neutral) return
    deltaE.set(rx, ry, rz, 'XYZ')
    deltaQ.setFromEuler(deltaE)
    bone.quaternion.copy(neutral).multiply(deltaQ)
  }

  return {
    valid: missingBones.length === 0,
    missingBones,
    neutralQuaternions,
    applyPose(pose: SingleHandPose) {
      if (missingBones.length > 0) return
      rotateFromNeutral(boneMap.wrist, pose.rotation[0], pose.rotation[1], pose.rotation[2])
      const t = clampThumbAngles(pose.thumb)
      rotateFromNeutral(boneMap.thumb[0], t.cmcFlex, -sideSign * t.cmcOpposition, -sideSign * t.cmcAbduct)
      rotateFromNeutral(boneMap.thumb[1], t.mcpFlex, 0, 0)
      rotateFromNeutral(boneMap.thumb[2], t.ipFlex, 0, 0)
      for (const fname of ['index', 'middle', 'ring', 'little'] as const) {
        const f = clampFingerAngles(pose[fname])
        const chain = boneMap[fname]
        rotateFromNeutral(chain[0], f.mcpFlex, 0, -sideSign * f.mcpSpread)
        rotateFromNeutral(chain[1], f.pipFlex, 0, 0)
        rotateFromNeutral(chain[2], f.dipFlex, 0, 0)
      }
    },
  }
}

// Warm anatomical clay/ivory sculpture palette fitting Parampara Proof's cultural editorial design
const SKIN_BASE_HEX = 0xdcb99a
const SKIN_HIGHLIGHT_HEX = 0xe8b959
const NAIL_HEX = 0xf4e3d2
const GOLD_RING_HEX = 0xd4a373
const GOLD_EMISSIVE_HEX = 0x8a5b14
const BURGUNDY_CUFF_HEX = 0x6b1d2c
const ANTIQUE_GOLD_HEX = 0xc9964c

function makeSkinMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: SKIN_BASE_HEX,
    roughness: 0.56,
    metalness: 0.04,
  })
}

function makeNailMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: NAIL_HEX,
    roughness: 0.35,
    metalness: 0.05,
  })
}

function makeHighlightRingMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: GOLD_RING_HEX,
    emissive: GOLD_EMISSIVE_HEX,
    emissiveIntensity: 0.55,
    roughness: 0.3,
    metalness: 0.55,
    transparent: true,
    opacity: 0.92,
  })
}

/** Creates a smooth tapered cylinder segment between y=0 and y=length with rounded end spheres. */
function addTaperedSegment(
  parent: THREE.Group,
  length: number,
  radiusBottom: number,
  radiusTop: number,
  material: THREE.MeshStandardMaterial,
  disposables: { geometries: THREE.BufferGeometry[]; materials: THREE.Material[] },
  includeBaseJoint = true,
) {
  const cylGeo = new THREE.CylinderGeometry(radiusTop, radiusBottom, length, 16, 1)
  cylGeo.translate(0, length / 2, 0)
  disposables.geometries.push(cylGeo)
  const cyl = new THREE.Mesh(cylGeo, material)
  cyl.castShadow = true
  cyl.receiveShadow = true
  parent.add(cyl)

  if (includeBaseJoint) {
    const baseGeo = new THREE.SphereGeometry(radiusBottom * 1.04, 14, 12)
    disposables.geometries.push(baseGeo)
    const base = new THREE.Mesh(baseGeo, material)
    base.castShadow = true
    parent.add(base)
  }

  const topGeo = new THREE.SphereGeometry(radiusTop * 1.02, 14, 12)
  topGeo.translate(0, length, 0)
  disposables.geometries.push(topGeo)
  const top = new THREE.Mesh(topGeo, material)
  top.castShadow = true
  parent.add(top)
}

function addFingernail(
  parent: THREE.Group,
  length: number,
  radius: number,
  nailMat: THREE.MeshStandardMaterial,
  disposables: { geometries: THREE.BufferGeometry[]; materials: THREE.Material[] },
) {
  const nailGeo = new THREE.SphereGeometry(radius * 0.82, 12, 10)
  nailGeo.scale(0.85, 1.18, 0.32)
  disposables.geometries.push(nailGeo)
  const nail = new THREE.Mesh(nailGeo, nailMat)
  // Fingernail sits on the dorsal (-Z) side near the distal tip
  nail.position.set(0, length * 0.72, -radius * 0.78)
  parent.add(nail)
}

function addJointRing(
  parent: THREE.Group,
  radius: number,
  yOffset: number,
  ringMat: THREE.MeshStandardMaterial,
  disposables: { geometries: THREE.BufferGeometry[]; materials: THREE.Material[] },
): THREE.Mesh {
  const geo = new THREE.TorusGeometry(radius * 1.18, 0.014, 10, 22)
  geo.rotateX(Math.PI / 2)
  disposables.geometries.push(geo)
  const mesh = new THREE.Mesh(geo, ringMat)
  mesh.position.set(0, yOffset, 0)
  mesh.visible = false
  parent.add(mesh)
  return mesh
}

/**
 * Builds a sculpted, anatomically proportioned procedural articulated 3D hand.
 * Right hand neutral coordinates: palm faces +Z, fingers point +Y, thumb on +X (radial), little on -X (ulnar).
 * Left hand mirrors X naturally so thumb sits on -X and little finger on +X.
 */
export function buildProceduralHand(side: HandSide): ArticulatedHandModel {
  const sideSign = side === 'right' ? 1 : -1
  const disposables: { geometries: THREE.BufferGeometry[]; materials: THREE.Material[] } = {
    geometries: [],
    materials: [],
  }

  const root = new THREE.Group()
  root.name = `hasta-hand-${side}`

  const wristPivot = new THREE.Group()
  wristPivot.name = `wrist-${side}`
  root.add(wristPivot)

  const palmMat = makeSkinMaterial()
  const nailMat = makeNailMaterial()
  const ringMat = makeHighlightRingMaterial()
  const cuffMat = new THREE.MeshStandardMaterial({
    color: BURGUNDY_CUFF_HEX,
    roughness: 0.48,
    metalness: 0.08,
  })
  const bangleMat = new THREE.MeshStandardMaterial({
    color: ANTIQUE_GOLD_HEX,
    roughness: 0.28,
    metalness: 0.72,
  })
  disposables.materials.push(palmMat, nailMat, ringMat, cuffMat, bangleMat)

  // Subtle forearm & traditional temple-gold / burgundy wrist bangle for refined cultural context
  const forearmGeo = new THREE.CylinderGeometry(0.32, 0.36, 0.62, 20)
  forearmGeo.scale(1.12, 1, 0.72)
  forearmGeo.translate(0, -0.34, 0)
  disposables.geometries.push(forearmGeo)
  const forearm = new THREE.Mesh(forearmGeo, palmMat)
  forearm.castShadow = true
  forearm.receiveShadow = true
  wristPivot.add(forearm)

  const bangleGeo = new THREE.TorusGeometry(0.36, 0.032, 12, 32)
  bangleGeo.scale(1.1, 0.74, 1)
  bangleGeo.rotateX(Math.PI / 2)
  disposables.geometries.push(bangleGeo)
  const bangle = new THREE.Mesh(bangleGeo, bangleMat)
  bangle.position.set(0, -0.14, 0)
  wristPivot.add(bangle)

  const cuffGeo = new THREE.CylinderGeometry(0.37, 0.39, 0.14, 24)
  cuffGeo.scale(1.12, 1, 0.76)
  disposables.geometries.push(cuffGeo)
  const cuff = new THREE.Mesh(cuffGeo, cuffMat)
  cuff.position.set(0, -0.58, 0)
  wristPivot.add(cuff)

  // Sculpted rounded palm silhouette using beveled ExtrudeGeometry
  const palmShape = new THREE.Shape()
  palmShape.moveTo(-0.34 * sideSign, 0.0)
  palmShape.bezierCurveTo(-0.44 * sideSign, 0.22, -0.46 * sideSign, 0.56, -0.41 * sideSign, 0.78)
  palmShape.bezierCurveTo(-0.38 * sideSign, 0.88, -0.22 * sideSign, 0.91, -0.1 * sideSign, 0.92)
  palmShape.bezierCurveTo(0.06 * sideSign, 0.94, 0.28 * sideSign, 0.92, 0.42 * sideSign, 0.84)
  palmShape.bezierCurveTo(0.5 * sideSign, 0.68, 0.52 * sideSign, 0.38, 0.44 * sideSign, 0.14)
  palmShape.bezierCurveTo(0.36 * sideSign, 0.01, 0.18 * sideSign, -0.04, 0.0, -0.04)
  palmShape.bezierCurveTo(-0.18 * sideSign, -0.04, -0.28 * sideSign, -0.02, -0.34 * sideSign, 0.0)

  const palmGeo = new THREE.ExtrudeGeometry(palmShape, {
    depth: 0.16,
    bevelEnabled: true,
    bevelSegments: 5,
    steps: 1,
    bevelSize: 0.065,
    bevelThickness: 0.065,
  })
  palmGeo.translate(0, 0, -0.08)
  disposables.geometries.push(palmGeo)
  const palmMesh = new THREE.Mesh(palmGeo, palmMat)
  palmMesh.castShadow = true
  palmMesh.receiveShadow = true
  wristPivot.add(palmMesh)

  // Thenar eminence (thumb muscle pad on palmar radial side) & hypothenar pad (ulnar edge)
  const thenarGeo = new THREE.SphereGeometry(0.24, 16, 14)
  thenarGeo.scale(0.9, 1.25, 0.62)
  disposables.geometries.push(thenarGeo)
  const thenar = new THREE.Mesh(thenarGeo, palmMat)
  thenar.position.set(sideSign * 0.24, 0.27, 0.08)
  wristPivot.add(thenar)

  const hypoGeo = new THREE.SphereGeometry(0.18, 14, 12)
  hypoGeo.scale(0.75, 1.55, 0.58)
  disposables.geometries.push(hypoGeo)
  const hypo = new THREE.Mesh(hypoGeo, palmMat)
  hypo.position.set(-sideSign * 0.29, 0.38, 0.05)
  wristPivot.add(hypo)

  const palmCenterAnchor = new THREE.Object3D()
  palmCenterAnchor.position.set(0, 0.48, 0.14)
  wristPivot.add(palmCenterAnchor)

  // Subtle palmar arch groups so palmCup creates realistic Kapota hollowing & Alapadma blooming
  const radialArchGroup = new THREE.Group()
  radialArchGroup.position.set(sideSign * 0.12, 0.45, 0)
  wristPivot.add(radialArchGroup)

  const ulnarArchGroup = new THREE.Group()
  ulnarArchGroup.position.set(-sideSign * 0.12, 0.45, 0)
  wristPivot.add(ulnarArchGroup)

  // Anatomical finger specs (proximal, middle, distal lengths & radii)
  const fingerSpecs: Record<
    FourFingerName,
    {
      x: number
      y: number
      z: number
      l1: number
      l2: number
      l3: number
      r1: number
      r2: number
      r3: number
      rTip: number
      parentArch: 'radial' | 'center' | 'ulnar'
    }
  > = {
    index: {
      x: sideSign * 0.31,
      y: 0.87,
      z: 0.01,
      l1: 0.42,
      l2: 0.27,
      l3: 0.21,
      r1: 0.102,
      r2: 0.088,
      r3: 0.078,
      rTip: 0.068,
      parentArch: 'radial',
    },
    middle: {
      x: sideSign * 0.09,
      y: 0.91,
      z: 0.0,
      l1: 0.46,
      l2: 0.30,
      l3: 0.22,
      r1: 0.104,
      r2: 0.09,
      r3: 0.08,
      rTip: 0.07,
      parentArch: 'center',
    },
    ring: {
      x: -sideSign * 0.13,
      y: 0.88,
      z: 0.01,
      l1: 0.43,
      l2: 0.28,
      l3: 0.21,
      r1: 0.098,
      r2: 0.084,
      r3: 0.074,
      rTip: 0.065,
      parentArch: 'ulnar',
    },
    little: {
      x: -sideSign * 0.33,
      y: 0.81,
      z: 0.025,
      l1: 0.34,
      l2: 0.22,
      l3: 0.18,
      r1: 0.086,
      r2: 0.074,
      r3: 0.065,
      rTip: 0.056,
      parentArch: 'ulnar',
    },
  }

  const fingers = {} as Record<FourFingerName, ArticulatedFingerRig>
  for (const name of ['index', 'middle', 'ring', 'little'] as const) {
    const spec = fingerSpecs[name]
    const fMat = makeSkinMaterial()
    disposables.materials.push(fMat)

    const mcp = new THREE.Group()
    mcp.name = `${side}-${name}-mcp`
    if (spec.parentArch === 'radial') {
      mcp.position.set(spec.x - sideSign * 0.12, spec.y - 0.45, spec.z)
      radialArchGroup.add(mcp)
    } else if (spec.parentArch === 'ulnar') {
      mcp.position.set(spec.x + sideSign * 0.12, spec.y - 0.45, spec.z)
      ulnarArchGroup.add(mcp)
    } else {
      mcp.position.set(spec.x, spec.y, spec.z)
      wristPivot.add(mcp)
    }

    addTaperedSegment(mcp, spec.l1, spec.r1, spec.r2, fMat, disposables, true)
    const mcpRing = addJointRing(mcp, spec.r1, 0.02, ringMat, disposables)

    const pip = new THREE.Group()
    pip.name = `${side}-${name}-pip`
    pip.position.set(0, spec.l1, 0)
    mcp.add(pip)
    addTaperedSegment(pip, spec.l2, spec.r2, spec.r3, fMat, disposables, false)
    const pipRing = addJointRing(pip, spec.r2, 0.0, ringMat, disposables)

    const dip = new THREE.Group()
    dip.name = `${side}-${name}-dip`
    dip.position.set(0, spec.l2, 0)
    pip.add(dip)
    addTaperedSegment(dip, spec.l3, spec.r3, spec.rTip, fMat, disposables, false)
    addFingernail(dip, spec.l3, spec.rTip, nailMat, disposables)
    const tipRing = addJointRing(dip, spec.rTip, spec.l3 * 0.85, ringMat, disposables)

    const tipAnchor = new THREE.Object3D()
    tipAnchor.position.set(0, spec.l3 + spec.rTip * 0.6, 0)
    dip.add(tipAnchor)

    fingers[name] = {
      name,
      mcp,
      pip,
      dip,
      tipAnchor,
      materials: [fMat],
      jointRings: [mcpRing, pipRing],
      tipRing,
    }
  }

  // Articulated 3-segment anatomical thumb mounted on radial-palmar base
  const thumbMat = makeSkinMaterial()
  disposables.materials.push(thumbMat)

  const cmcYaw = new THREE.Group()
  cmcYaw.name = `${side}-thumb-cmc-yaw`
  cmcYaw.position.set(sideSign * 0.36, 0.22, 0.07)
  wristPivot.add(cmcYaw)

  const cmcAbduct = new THREE.Group()
  cmcAbduct.name = `${side}-thumb-cmc-abduct`
  cmcYaw.add(cmcAbduct)

  const cmcFlex = new THREE.Group()
  cmcFlex.name = `${side}-thumb-cmc-flex`
  cmcAbduct.add(cmcFlex)
  addTaperedSegment(cmcFlex, 0.36, 0.132, 0.114, thumbMat, disposables, true)
  const thumbCmcRing = addJointRing(cmcFlex, 0.125, 0.05, ringMat, disposables)

  const thumbMcp = new THREE.Group()
  thumbMcp.name = `${side}-thumb-mcp`
  thumbMcp.position.set(0, 0.36, 0)
  cmcFlex.add(thumbMcp)
  addTaperedSegment(thumbMcp, 0.31, 0.112, 0.098, thumbMat, disposables, false)
  const thumbMcpRing = addJointRing(thumbMcp, 0.106, 0, ringMat, disposables)

  const thumbIp = new THREE.Group()
  thumbIp.name = `${side}-thumb-ip`
  thumbIp.position.set(0, 0.31, 0)
  thumbMcp.add(thumbIp)
  addTaperedSegment(thumbIp, 0.25, 0.096, 0.082, thumbMat, disposables, false)
  addFingernail(thumbIp, 0.25, 0.082, nailMat, disposables)
  const thumbTipRing = addJointRing(thumbIp, 0.084, 0.21, ringMat, disposables)

  const thumbTipAnchor = new THREE.Object3D()
  thumbTipAnchor.position.set(0, 0.25 + 0.05, 0)
  thumbIp.add(thumbTipAnchor)

  const thumb: ArticulatedThumbRig = {
    cmcYaw,
    cmcAbduct,
    cmcFlex,
    mcp: thumbMcp,
    ip: thumbIp,
    tipAnchor: thumbTipAnchor,
    materials: [thumbMat],
    jointRings: [thumbCmcRing, thumbMcpRing],
    tipRing: thumbTipRing,
  }

  return {
    side,
    root,
    wristPivot,
    palmCenterAnchor,
    palmMaterials: [palmMat],
    radialArchGroup,
    ulnarArchGroup,
    thumb,
    fingers,
    dispose() {
      for (const g of disposables.geometries) g.dispose()
      for (const m of disposables.materials) m.dispose()
    },
  }
}

function applySingleHandToModel(model: ArticulatedHandModel, pose: SingleHandPose) {
  const sideSign = model.side === 'right' ? 1 : -1
  model.root.position.set(pose.position[0], pose.position[1], pose.position[2])
  // Use quaternion conversion for smooth, predictable wrist orientation
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(pose.rotation[0], pose.rotation[1], pose.rotation[2], 'XYZ'))
  model.wristPivot.quaternion.copy(q)

  const cup = clamp(pose.palmCup, 0, 1)
  model.radialArchGroup.rotation.y = -sideSign * cup * 0.26
  model.ulnarArchGroup.rotation.y = sideSign * cup * 0.3

  const t: ThumbJointAngles = clampThumbAngles(pose.thumb)
  // Negative Y rotation swings the right thumb forward into +Z across the palm; mirrored for left hand
  model.thumb.cmcYaw.rotation.y = -sideSign * t.cmcOpposition
  // Outward abduction away from index finger
  model.thumb.cmcAbduct.rotation.z = -sideSign * t.cmcAbduct
  // Forward palmar flexion
  model.thumb.cmcFlex.rotation.x = t.cmcFlex
  model.thumb.mcp.rotation.x = t.mcpFlex
  model.thumb.ip.rotation.x = t.ipFlex

  for (const fname of ['index', 'middle', 'ring', 'little'] as const) {
    const f: FingerJointAngles = clampFingerAngles(pose[fname])
    const rig = model.fingers[fname]
    rig.mcp.rotation.x = f.mcpFlex
    rig.mcp.rotation.z = -sideSign * f.mcpSpread
    rig.pip.rotation.x = f.pipFlex
    rig.dip.rotation.x = f.dipFlex
  }
}

/**
 * Reusable HandRigController supporting single-hand and double-hand configurations,
 * finger highlighting, fingertip contact indicators, world-position queries, and clean disposal.
 */
export class HandRigController {
  public readonly group = new THREE.Group()
  public readonly rightHand: ArticulatedHandModel
  public readonly leftHand: ArticulatedHandModel
  private currentPose: HandPoseDefinition
  private configuration: 'single_hand' | 'double_hand' = 'single_hand'

  constructor() {
    this.group.name = 'hasta-rig-root'
    this.rightHand = buildProceduralHand('right')
    this.leftHand = buildProceduralHand('left')
    this.group.add(this.rightHand.root)
    this.group.add(this.leftHand.root)
    this.leftHand.root.visible = false
    this.currentPose = createNeutralPose('single_hand')
    this.applyPose(this.currentPose)
  }

  public getConfiguration(): 'single_hand' | 'double_hand' {
    return this.configuration
  }

  public getPose(): HandPoseDefinition {
    return this.currentPose
  }

  public applyPose(pose: HandPoseDefinition): void {
    this.currentPose = pose
    this.configuration = pose.configuration
    this.rightHand.root.visible = true
    applySingleHandToModel(this.rightHand, pose.right)
    if (pose.configuration === 'double_hand' && pose.left) {
      this.leftHand.root.visible = true
      applySingleHandToModel(this.leftHand, pose.left)
    } else {
      this.leftHand.root.visible = false
    }
  }

  public resetToNeutral(configuration: 'single_hand' | 'double_hand' = this.configuration): void {
    this.applyPose(createNeutralPose(configuration))
    this.setHighlights([])
  }

  public setHighlights(
    highlighted: FingerIdentifier[],
    activeHands?: HandSide[],
    contactIndicator?: { hand: HandSide; fingers: FiveFingerName[] },
  ): void {
    const set = new Set(highlighted)
    const handsToHighlight = new Set<HandSide>(
      activeHands && activeHands.length > 0
        ? activeHands
        : this.configuration === 'double_hand'
          ? ['right', 'left']
          : ['right'],
    )

    const applyForHand = (model: ArticulatedHandModel) => {
      const active = handsToHighlight.has(model.side)
      const palmActive = active && (set.has('palm') || set.has('wrist'))
      for (const m of model.palmMaterials) {
        m.color.setHex(palmActive ? 0xe4c69f : SKIN_BASE_HEX)
        m.emissive.setHex(palmActive ? 0x5c3d10 : 0x000000)
        m.emissiveIntensity = palmActive ? 0.16 : 0
      }

      const thumbOn = active && set.has('thumb')
      for (const m of model.thumb.materials) {
        m.color.setHex(thumbOn ? SKIN_HIGHLIGHT_HEX : SKIN_BASE_HEX)
        m.emissive.setHex(thumbOn ? GOLD_EMISSIVE_HEX : 0x000000)
        m.emissiveIntensity = thumbOn ? 0.28 : 0
      }
      for (const r of model.thumb.jointRings) r.visible = thumbOn
      const thumbContact = Boolean(contactIndicator && contactIndicator.hand === model.side && contactIndicator.fingers.includes('thumb'))
      model.thumb.tipRing.visible = thumbOn || thumbContact

      for (const fname of ['index', 'middle', 'ring', 'little'] as const) {
        const rig = model.fingers[fname]
        const on = active && set.has(fname)
        for (const m of rig.materials) {
          m.color.setHex(on ? SKIN_HIGHLIGHT_HEX : SKIN_BASE_HEX)
          m.emissive.setHex(on ? GOLD_EMISSIVE_HEX : 0x000000)
          m.emissiveIntensity = on ? 0.28 : 0
        }
        for (const r of rig.jointRings) r.visible = on
        const tipContact = Boolean(contactIndicator && contactIndicator.hand === model.side && contactIndicator.fingers.includes(fname))
        rig.tipRing.visible = on || tipContact
      }
    }

    applyForHand(this.rightHand)
    applyForHand(this.leftHand)
  }

  /** Returns world position of a fingertip or palm center for overlay labels and geometric verification tests. */
  public getAnchorWorldPosition(side: HandSide, part: FiveFingerName | 'palm'): THREE.Vector3 {
    this.group.updateMatrixWorld(true)
    const model = side === 'right' ? this.rightHand : this.leftHand
    const out = new THREE.Vector3()
    if (part === 'palm') {
      model.palmCenterAnchor.getWorldPosition(out)
    } else if (part === 'thumb') {
      model.thumb.tipAnchor.getWorldPosition(out)
    } else {
      model.fingers[part].tipAnchor.getWorldPosition(out)
    }
    return out
  }

  public dispose(): void {
    this.rightHand.dispose()
    this.leftHand.dispose()
  }
}
