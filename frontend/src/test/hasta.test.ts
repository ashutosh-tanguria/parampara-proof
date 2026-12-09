import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { ANIMATED_HASTA_DEFINITIONS, HASTA_BY_SLUG } from '../lib/hasta/gestures'
import { validateHastaDefinition, validateHandPose, createNeutralPose } from '../lib/hasta/schema'
import { HandRigController, createGlbBoneAdapter, STANDARD_WEBXR_BONE_MAP } from '../lib/hasta/rigController'
import { HastaAnimationEngine } from '../lib/hasta/animationEngine'
import { buildLandmarkObservations } from '../lib/hasta/landmarkChecks'
import type { LocalizationResponse } from '../lib/mudra'

describe('Hasta Studio gesture definitions and schema validation', () => {
  it('validates all 14 authored animated gestures with unique ids, valid poses, and source references', () => {
    expect(ANIMATED_HASTA_DEFINITIONS.length).toBeGreaterThanOrEqual(12)
    const ids = new Set<string>()
    const slugs = new Set<string>()
    const modelLabels = new Set<string>()

    let singleCount = 0
    let doubleCount = 0
    for (const def of ANIMATED_HASTA_DEFINITIONS) {
      expect(ids.has(def.id)).toBe(false)
      expect(slugs.has(def.slug)).toBe(false)
      expect(modelLabels.has(def.modelLabel)).toBe(false)
      ids.add(def.id)
      slugs.add(def.slug)
      modelLabels.add(def.modelLabel)

      const res = validateHastaDefinition(def)
      expect(res.errors, `Validation failed for ${def.slug}`).toEqual([])
      expect(res.valid).toBe(true)
      expect(def.animationStatus).toBe('available')
      expect(def.visualizationType).toBe('procedural_articulated')
      expect(def.reviewStatus).toBe('team_curated_pending_practitioner_review')

      if (def.gestureType === 'single_hand') singleCount++
      if (def.gestureType === 'double_hand') doubleCount++
    }
    expect(singleCount).toBeGreaterThanOrEqual(8)
    expect(doubleCount).toBeGreaterThanOrEqual(4)
  })

  it('rejects malformed or anatomically out-of-range pose definitions', () => {
    const bad = createNeutralPose('single_hand')
    bad.right.index.mcpFlex = 5.5 // impossible angle
    const res = validateHandPose(bad)
    expect(res.valid).toBe(false)
    expect(res.errors.some((e) => e.includes('mcpFlex'))).toBe(true)

    const missingLeft = createNeutralPose('single_hand')
    missingLeft.configuration = 'double_hand'
    const res2 = validateHandPose(missingLeft)
    expect(res2.valid).toBe(false)
    expect(res2.errors.some((e) => e.includes('left'))).toBe(true)
  })

  it('ensures no two gestures share identical final poses', () => {
    const serialized = new Set<string>()
    for (const def of ANIMATED_HASTA_DEFINITIONS) {
      const key = JSON.stringify(def.finalPose)
      expect(serialized.has(key), `Duplicate finalPose on ${def.slug}`).toBe(false)
      serialized.add(key)
    }
  })
})

describe('HandRigController kinematics and anatomical contact checks', () => {
  it('supports single-hand and double-hand configurations, highlights, and disposal', () => {
    const rig = new HandRigController()
    expect(rig.getConfiguration()).toBe('single_hand')
    expect(rig.leftHand.root.visible).toBe(false)

    // Switch to double-hand Anjali
    rig.applyPose(HASTA_BY_SLUG.anjali.finalPose)
    expect(rig.getConfiguration()).toBe('double_hand')
    expect(rig.rightHand.root.visible).toBe(true)
    expect(rig.leftHand.root.visible).toBe(true)

    // Highlight ring + thumb
    rig.setHighlights(['ring', 'thumb'], ['right'], { hand: 'right', fingers: ['ring', 'thumb'] })
    expect(rig.rightHand.fingers.ring.tipRing.visible).toBe(true)
    expect(rig.rightHand.thumb.tipRing.visible).toBe(true)
    expect(rig.rightHand.fingers.index.tipRing.visible).toBe(false)

    // Verify Kapota palms are more separated at center than flat Anjali palms
    rig.applyPose(HASTA_BY_SLUG.anjali.finalPose)
    const anjaliPalmDist = rig
      .getAnchorWorldPosition('right', 'palm')
      .distanceTo(rig.getAnchorWorldPosition('left', 'palm'))

    rig.applyPose(HASTA_BY_SLUG.kapotham.finalPose)
    const kapotaPalmDist = rig
      .getAnchorWorldPosition('right', 'palm')
      .distanceTo(rig.getAnchorWorldPosition('left', 'palm'))
    expect(kapotaPalmDist).toBeGreaterThan(anjaliPalmDist + 0.15)

    // Verify Mayura brings thumb tip close to ring fingertip (closer than neutral)
    rig.resetToNeutral('single_hand')
    const neutralThumbRing = rig
      .getAnchorWorldPosition('right', 'thumb')
      .distanceTo(rig.getAnchorWorldPosition('right', 'ring'))

    rig.applyPose(HASTA_BY_SLUG.mayura.finalPose)
    const mayuraThumbRing = rig
      .getAnchorWorldPosition('right', 'thumb')
      .distanceTo(rig.getAnchorWorldPosition('right', 'ring'))
    expect(mayuraThumbRing).toBeLessThan(neutralThumbRing * 0.45)

    // Verify Hamsasya brings thumb tip close to index fingertip (closer than neutral)
    rig.resetToNeutral('single_hand')
    const neutralThumbIndex = rig
      .getAnchorWorldPosition('right', 'thumb')
      .distanceTo(rig.getAnchorWorldPosition('right', 'index'))

    rig.applyPose(HASTA_BY_SLUG.hamsasyam.finalPose)
    const hamsaThumbIndex = rig
      .getAnchorWorldPosition('right', 'thumb')
      .distanceTo(rig.getAnchorWorldPosition('right', 'index'))
    expect(hamsaThumbIndex).toBeLessThan(neutralThumbIndex * 0.45)

    // Verify Shivalinga places right hand above left palm pedestal
    rig.applyPose(HASTA_BY_SLUG.shivalinga.finalPose)
    const rightThumbY = rig.getAnchorWorldPosition('right', 'thumb').y
    const leftPalmY = rig.getAnchorWorldPosition('left', 'palm').y
    expect(rightThumbY).toBeGreaterThan(leftPalmY + 0.4)

    rig.dispose()
  })

  it('validates GlbBoneMappingAdapter against missing and present bone hierarchies', () => {
    const emptySkel = new THREE.Skeleton([])
    const badAdapter = createGlbBoneAdapter(emptySkel)
    expect(badAdapter.valid).toBe(false)
    expect(badAdapter.missingBones).toContain('wrist')

    const boneNames = [
      STANDARD_WEBXR_BONE_MAP.wrist,
      ...STANDARD_WEBXR_BONE_MAP.thumb,
      ...STANDARD_WEBXR_BONE_MAP.index,
      ...STANDARD_WEBXR_BONE_MAP.middle,
      ...STANDARD_WEBXR_BONE_MAP.ring,
      ...STANDARD_WEBXR_BONE_MAP.little,
    ]
    const bones = boneNames.map((n) => {
      const b = new THREE.Bone()
      b.name = n
      b.quaternion.setFromEuler(new THREE.Euler(0.1, 0.2, 0.3))
      return b
    })
    const skel = new THREE.Skeleton(bones)
    const goodAdapter = createGlbBoneAdapter(skel)
    expect(goodAdapter.valid).toBe(true)
    expect(goodAdapter.missingBones).toEqual([])
    expect(goodAdapter.neutralQuaternions.size).toBe(boneNames.length)
    goodAdapter.applyPose(HASTA_BY_SLUG.pathaka.finalPose.right)
  })
})

describe('HastaAnimationEngine playback, speed, seeking, and cleanup', () => {
  it('supports step progression, pause/resume, replay, speed, reduced motion, and gesture switching', () => {
    const engine = new HastaAnimationEngine()
    engine.loadGesture(HASTA_BY_SLUG.mayura, 0)
    expect(engine.getSnapshot().gestureSlug).toBe('mayura')
    expect(engine.getSnapshot().stepIndex).toBe(0)
    expect(engine.getSnapshot().isPlaying).toBe(true)

    // Advance half a step at 1x
    engine.tick(325)
    expect(engine.getSnapshot().stepProgress).toBeGreaterThan(0.4)
    expect(engine.getSnapshot().stepProgress).toBeLessThan(0.7)

    // Pause freezes progress
    engine.pause()
    const pausedProg = engine.getSnapshot().stepProgress
    expect(engine.tick(500)).toBe(false)
    expect(engine.getSnapshot().stepProgress).toBe(pausedProg)

    // Speed 1.5x resumes and finishes quickly
    engine.setSpeed(1.5)
    engine.play()
    engine.tick(500)
    expect(engine.getSnapshot().stepProgress).toBe(1)
    expect(engine.getSnapshot().isPlaying).toBe(false)

    // Next step & previous step
    engine.nextStep()
    expect(engine.getSnapshot().stepIndex).toBe(1)
    engine.previousStep()
    expect(engine.getSnapshot().stepIndex).toBe(0)

    // Replay full gesture enables autoplay and steps through
    engine.replayFullGesture()
    expect(engine.getSnapshot().autoplay).toBe(true)
    expect(engine.getSnapshot().stepIndex).toBe(0)

    // Timeline seek jumps cleanly and stops playback
    engine.seekTimeline(0.75)
    expect(engine.getSnapshot().isPlaying).toBe(false)
    expect(engine.getSnapshot().stepIndex).toBe(3)

    // Switching gesture cancels active playback and loads new gesture at step 0
    engine.loadGesture(HASTA_BY_SLUG.anjali, 0)
    expect(engine.getSnapshot().gestureSlug).toBe('anjali')
    expect(engine.getSnapshot().stepIndex).toBe(0)
    expect(engine.getSnapshot().currentPose.configuration).toBe('double_hand')

    // Reduced motion jumps instantaneously
    engine.setReducedMotion(true)
    engine.goToStep(2)
    expect(engine.getSnapshot().stepIndex).toBe(2)
    expect(engine.getSnapshot().stepProgress).toBe(1)
    expect(engine.getSnapshot().isPlaying).toBe(false)

    // Reset returns cleanly to step 0
    engine.reset()
    expect(engine.getSnapshot().stepIndex).toBe(0)
    expect(engine.getSnapshot().isPlaying).toBe(false)
  })
})

describe('Optional MediaPipe landmark geometric observations', () => {
  it('computes descriptive normalized measurements without inventing correctness grades', () => {
    const lm = Array.from({ length: 21 }, (_, i) => ({ x: 0.5 + i * 0.005, y: 0.5 - i * 0.01 }))
    lm[0] = { x: 0.5, y: 0.8 } // wrist
    lm[9] = { x: 0.5, y: 0.55 } // middle MCP (palm scale = 0.25)
    lm[4] = { x: 0.52, y: 0.48 } // thumb tip
    lm[16] = { x: 0.53, y: 0.49 } // ring tip (very close!)

    const loc: LocalizationResponse = {
      domain: 'dance',
      tradition: 'bharatanatyam',
      expected_gesture_type: 'single_hand',
      detector_available: true,
      detector_source: 'mediapipe',
      image_width: 640,
      image_height: 480,
      framing: 'close_up_hand',
      hands_detected: 1,
      people_detected: 1,
      multi_person_ambiguous: false,
      hands: [
        {
          index: 0,
          handedness: 'Right',
          score: 0.94,
          box: { x: 0.2, y: 0.2, w: 0.5, h: 0.6 },
          pixel_width: 320,
          pixel_height: 288,
          clipped_edges: [],
          landmarks: lm,
          source: 'hand_landmarker',
        },
      ],
      combined_box: null,
      recommended_box: { x: 0.2, y: 0.2, w: 0.5, h: 0.6 },
      recommended_mode: 'automatic_hand_crop',
      quality_status: 'suitable',
      blur_score: 120,
      brightness: 135,
      warnings: [],
      guidance: [],
      localization_ms: 14,
    }

    const obs = buildLandmarkObservations(loc, 'single_hand', 'mayura')
    expect(obs.some((o) => o.id === 'thumb-ring-distance')).toBe(true)
    expect(obs.some((o) => o.category === 'instructional_note' && o.detail.includes('never an automated correctness grade'))).toBe(true)
  })
})
