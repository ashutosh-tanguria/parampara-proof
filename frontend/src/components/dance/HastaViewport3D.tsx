import { useCallback, useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { Eye, EyeOff, RotateCcw, Sparkles, Tag } from 'lucide-react'
import { CAMERA_PRESETS } from '../../lib/hasta/gestures'
import { HandRigController } from '../../lib/hasta/rigController'
import type { HastaAnimationEngine } from '../../lib/hasta/animationEngine'
import type {
  CameraPresetId,
  FingerIdentifier,
  HandPoseDefinition,
  HandSide,
  HastaStep,
} from '../../lib/hasta/types'
import { cn } from '../../lib/cn'

interface ProjectedLabel {
  id: string
  text: string
  x: number
  y: number
  highlighted: boolean
  visible: boolean
}

function fingerBentState(mcpFlex: number, pipFlex: number): 'Extended' | 'Curved' | 'Folded' {
  const sum = mcpFlex + pipFlex
  if (sum > 2.0) return 'Folded'
  if (sum > 0.6) return 'Curved'
  return 'Extended'
}

/**
 * Accessible 2D SVG + textual hand articulation fallback when WebGL is unavailable,
 * disabled, or when the learner chooses 2D Diagram Mode.
 */
function Accessible2DHandDiagram({
  pose,
  step,
  gestureName,
  reason,
}: {
  pose: HandPoseDefinition
  step: HastaStep | null
  gestureName: string
  reason?: string
}) {
  const hi = new Set<FingerIdentifier>(step?.highlightedFingers ?? [])
  const renderHandCard = (side: HandSide) => {
    const h = side === 'right' ? pose.right : pose.left
    if (!h) return null
    const items: { id: FingerIdentifier; label: string; state: string; x: number; y: number }[] = [
      {
        id: 'thumb',
        label: 'Thumb',
        state: h.thumb.cmcOpposition > 0.85 ? 'Opposed / Across' : h.thumb.cmcAbduct > 0.65 ? 'Extended Out' : 'Tucked',
        x: side === 'right' ? 158 : 42,
        y: 122,
      },
      { id: 'index', label: 'Index', state: fingerBentState(h.index.mcpFlex, h.index.pipFlex), x: side === 'right' ? 132 : 68, y: 42 },
      { id: 'middle', label: 'Middle', state: fingerBentState(h.middle.mcpFlex, h.middle.pipFlex), x: 100, y: 28 },
      { id: 'ring', label: 'Ring', state: fingerBentState(h.ring.mcpFlex, h.ring.pipFlex), x: side === 'right' ? 72 : 128, y: 44 },
      { id: 'little', label: 'Little', state: fingerBentState(h.little.mcpFlex, h.little.pipFlex), x: side === 'right' ? 46 : 154, y: 68 },
    ]
    return (
      <div key={side} className="rounded-card border border-parchment-300 bg-white/95 p-3">
        <p className="text-center text-[0.7rem] font-bold uppercase tracking-wider text-burgundy">
          {side === 'right' ? 'Right Hand' : 'Left Hand'} · 2D Articulation Diagram
        </p>
        <svg viewBox="0 0 200 185" className="mx-auto mt-2 h-44 w-44" role="img" aria-label={`${gestureName} ${side} hand diagram`}>
          <rect
            x="56"
            y="88"
            width="88"
            height="72"
            rx="24"
            fill={hi.has('palm') ? '#F3DFC1' : '#EAD6BF'}
            stroke="#6B1D2C"
            strokeWidth="2"
          />
          {items.map((f) => {
            const active = hi.has(f.id)
            const folded = f.state === 'Folded'
            return (
              <g key={f.id}>
                <line
                  x1={100 + (f.x - 100) * 0.48}
                  y1={f.id === 'thumb' ? 132 : 92}
                  x2={f.x}
                  y2={folded ? f.y + 34 : f.y}
                  stroke={active ? '#C68B2C' : '#8C6A50'}
                  strokeWidth={active ? 10 : 8}
                  strokeLinecap="round"
                />
                <circle
                  cx={f.x}
                  cy={folded ? f.y + 34 : f.y}
                  r={active ? 8 : 6}
                  fill={active ? '#E9C46A' : '#DCB99A'}
                  stroke="#6B1D2C"
                  strokeWidth="1.5"
                />
              </g>
            )
          })}
        </svg>
        <ul className="mt-2 grid grid-cols-2 gap-1.5 text-[0.72rem]">
          {items.map((f) => (
            <li
              key={f.id}
              className={cn(
                'rounded px-2 py-1',
                hi.has(f.id) ? 'border border-ochre bg-ochre-50 font-semibold text-burgundy-dark' : 'bg-parchment-100 text-ink',
              )}
            >
              {f.label}: <span className="font-normal text-muted">{f.state}</span>
            </li>
          ))}
        </ul>
      </div>
    )
  }

  return (
    <div
      className="flex h-full min-h-[340px] flex-col justify-between rounded-card border border-ochre/60 bg-gradient-to-b from-parchment-50 to-parchment-200/70 p-4"
      data-testid="hasta-2d-fallback"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="rounded bg-burgundy-50 px-2 py-0.5 text-[0.7rem] font-bold uppercase tracking-wider text-burgundy">
          Accessible 2D Reference View
        </span>
        {reason && <span className="text-xs text-muted">{reason}</span>}
      </div>
      <div className={cn('my-3 grid gap-3', pose.configuration === 'double_hand' ? 'sm:grid-cols-2' : 'mx-auto max-w-xs w-full')}>
        {pose.configuration === 'double_hand' && renderHandCard('left')}
        {renderHandCard('right')}
      </div>
      {step && (
        <p className="rounded-control border border-parchment-300 bg-white/90 px-3 py-2 text-xs leading-5 text-ink">
          <strong className="text-burgundy-dark">{step.title}:</strong> {step.instruction}
        </p>
      )}
    </div>
  )
}

export function HastaViewport3D({
  engine,
  pose,
  step,
  gestureName,
  configuration,
  recommendedPreset,
  autoCamera,
  onToggleAutoCamera,
  showLabels,
  onToggleLabels,
  force2D,
  onToggle2D,
  compact = false,
}: {
  engine: HastaAnimationEngine
  pose: HandPoseDefinition
  step: HastaStep | null
  gestureName: string
  configuration: 'single_hand' | 'double_hand'
  recommendedPreset?: CameraPresetId
  autoCamera: boolean
  onToggleAutoCamera: () => void
  showLabels: boolean
  onToggleLabels: () => void
  force2D: boolean
  onToggle2D: () => void
  compact?: boolean
}) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const rigRef = useRef<HandRigController | null>(null)
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null)
  const controlsRef = useRef<OrbitControls | null>(null)
  const needsRenderRef = useRef(true)
  const cameraTargetGoal = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null)

  const [webglError, setWebglError] = useState<string | null>(null)
  const [activePreset, setActivePreset] = useState<CameraPresetId>(
    configuration === 'double_hand' ? 'doubleFront' : 'front',
  )
  const [fps, setFps] = useState<number | null>(null)
  const [labels, setLabels] = useState<ProjectedLabel[]>([])

  const applyCameraPreset = useCallback((presetId: CameraPresetId, instant = false) => {
    const preset = CAMERA_PRESETS[presetId] ?? CAMERA_PRESETS.front
    setActivePreset(presetId)
    const cam = cameraRef.current
    const ctrls = controlsRef.current
    if (!cam || !ctrls) return
    if (instant) {
      cam.position.set(...preset.position)
      ctrls.target.set(...preset.target)
      ctrls.update()
      cameraTargetGoal.current = null
    } else {
      cameraTargetGoal.current = {
        pos: new THREE.Vector3(...preset.position),
        target: new THREE.Vector3(...preset.target),
      }
    }
    needsRenderRef.current = true
  }, [])

  // Project 3D fingertip anchors into 2D screen coordinates for accurate finger annotations
  const updateProjectedLabels = useCallback(() => {
    const container = containerRef.current
    const rig = rigRef.current
    const cam = cameraRef.current
    if (!container || !rig || !cam || !showLabels) {
      setLabels([])
      return
    }
    const w = container.clientWidth
    const h = container.clientHeight
    if (!w || !h) return

    const hi = new Set<FingerIdentifier>(step?.highlightedFingers ?? [])
    const sides: HandSide[] = configuration === 'double_hand' ? ['left', 'right'] : ['right']
    const parts: { key: 'thumb' | 'index' | 'middle' | 'ring' | 'little'; name: string }[] = [
      { key: 'thumb', name: 'Thumb' },
      { key: 'index', name: 'Index' },
      { key: 'middle', name: 'Middle' },
      { key: 'ring', name: 'Ring' },
      { key: 'little', name: 'Little' },
    ]
    const next: ProjectedLabel[] = []
    for (const side of sides) {
      for (const p of parts) {
        const world = rig.getAnchorWorldPosition(side, p.key)
        world.project(cam)
        const visible = world.z >= -1 && world.z <= 1
        const x = (world.x * 0.5 + 0.5) * w
        const y = (-world.y * 0.5 + 0.5) * h
        next.push({
          id: `${side}-${p.key}`,
          text: configuration === 'double_hand' ? `${side === 'left' ? 'L' : 'R'}·${p.name}` : p.name,
          x,
          y,
          highlighted: hi.has(p.key),
          visible: visible && x > 14 && x < w - 14 && y > 14 && y < h - 14,
        })
      }
    }
    setLabels(next)
  }, [configuration, showLabels, step?.highlightedFingers])

  // Keep rig synchronized whenever React pose or highlights change
  useEffect(() => {
    const rig = rigRef.current
    if (!rig) return
    rig.applyPose(pose)
    rig.setHighlights(
      step?.highlightedFingers ?? [],
      step?.activeHands,
      step?.contactIndicator,
    )
    needsRenderRef.current = true
    if (showLabels) updateProjectedLabels()
  }, [pose, step, showLabels, updateProjectedLabels])

  // Optional auto camera preset on step change
  useEffect(() => {
    if (!autoCamera) return
    const targetPreset =
      recommendedPreset ?? (configuration === 'double_hand' ? 'doubleFront' : 'front')
    applyCameraPreset(targetPreset, false)
  }, [recommendedPreset, configuration, autoCamera, applyCameraPreset])

  // Initialize Three.js scene & on-demand render loop
  useEffect(() => {
    if (force2D) return
    const container = containerRef.current
    if (!container) return

    let renderer: THREE.WebGLRenderer | null = null
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'default',
      })
    } catch {
      setWebglError('WebGL is unavailable on this browser or graphics driver.')
      return
    }
    setWebglError(null)

    const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.75)
    renderer.setPixelRatio(pixelRatio)
    renderer.setSize(container.clientWidth || 640, container.clientHeight || 420)
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.06
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap

    container.innerHTML = ''
    renderer.domElement.style.display = 'block'
    renderer.domElement.style.width = '100%'
    renderer.domElement.style.height = '100%'
    renderer.domElement.setAttribute('aria-label', `Interactive 3D hand demonstration for ${gestureName}`)
    container.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0xf7f1e5)

    // Warm museum 3-point lighting tailored for Intel integrated GPUs (no expensive post-processing)
    const hemi = new THREE.HemisphereLight(0xfff9ef, 0xd8c3aa, 1.15)
    scene.add(hemi)

    const keyLight = new THREE.DirectionalLight(0xfff5e4, 1.45)
    keyLight.position.set(3.2, 5.4, 4.8)
    keyLight.castShadow = true
    keyLight.shadow.mapSize.set(512, 512)
    keyLight.shadow.camera.near = 1
    keyLight.shadow.camera.far = 16
    keyLight.shadow.camera.left = -3
    keyLight.shadow.camera.right = 3
    keyLight.shadow.camera.top = 3
    keyLight.shadow.camera.bottom = -3
    keyLight.shadow.bias = -0.0005
    scene.add(keyLight)

    const fillLight = new THREE.DirectionalLight(0xf3dfe3, 0.55)
    fillLight.position.set(-4.0, 2.2, 2.5)
    scene.add(fillLight)

    const rimLight = new THREE.DirectionalLight(0xe9c46a, 0.45)
    rimLight.position.set(0.5, 3.0, -4.5)
    scene.add(rimLight)

    // Subtle cultural studio pedestal disc for grounding spatial perception
    const plinthGeo = new THREE.CylinderGeometry(1.75, 1.88, 0.08, 40)
    const plinthMat = new THREE.MeshStandardMaterial({
      color: 0xeadfcf,
      roughness: 0.85,
      metalness: 0.05,
    })
    const plinth = new THREE.Mesh(plinthGeo, plinthMat)
    plinth.position.set(0, -1.04, 0)
    plinth.receiveShadow = true
    scene.add(plinth)

    const ringGeo = new THREE.RingGeometry(1.62, 1.67, 48)
    ringGeo.rotateX(-Math.PI / 2)
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xc9964c, transparent: true, opacity: 0.45 })
    const ring = new THREE.Mesh(ringGeo, ringMat)
    ring.position.set(0, -0.995, 0)
    scene.add(ring)

    const initialPreset = CAMERA_PRESETS[configuration === 'double_hand' ? 'doubleFront' : 'front']
    const camera = new THREE.PerspectiveCamera(
      36,
      (container.clientWidth || 640) / Math.max(1, container.clientHeight || 420),
      0.1,
      40,
    )
    camera.position.set(...initialPreset.position)
    cameraRef.current = camera

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.09
    controls.minDistance = 2.2
    controls.maxDistance = 8.5
    controls.minPolarAngle = 0.25
    controls.maxPolarAngle = Math.PI - 0.35
    controls.target.set(...initialPreset.target)
    controls.update()
    controlsRef.current = controls

    const rig = new HandRigController()
    rig.applyPose(pose)
    rig.setHighlights(step?.highlightedFingers ?? [], step?.activeHands, step?.contactIndicator)
    scene.add(rig.group)
    rigRef.current = rig

    let controlsActive = false
    const onControlStart = () => {
      cameraTargetGoal.current = null
      controlsActive = true
      needsRenderRef.current = true
    }
    const onControlChange = () => {
      needsRenderRef.current = true
    }
    const onControlEnd = () => {
      controlsActive = false
      needsRenderRef.current = true
    }
    controls.addEventListener('start', onControlStart)
    controls.addEventListener('change', onControlChange)
    controls.addEventListener('end', onControlEnd)

    // Handle context loss gracefully
    const onContextLost = (e: Event) => {
      e.preventDefault()
      setWebglError('Graphics context was paused; switched to accessible 2D diagram view.')
    }
    renderer.domElement.addEventListener('webglcontextlost', onContextLost)

    const ro = new ResizeObserver(() => {
      if (!container || !renderer) return
      const w = container.clientWidth
      const h = container.clientHeight
      if (w > 0 && h > 0) {
        camera.aspect = w / h
        camera.updateProjectionMatrix()
        renderer.setSize(w, h)
        needsRenderRef.current = true
      }
    })
    ro.observe(container)

    let rafId = 0
    let disposed = false
    let lastTime = performance.now()
    let fpsFrames = 0
    let fpsWindowStart = lastTime

    const loop = (now: number) => {
      if (disposed) return
      rafId = window.requestAnimationFrame(loop)
      if (document.hidden) {
        lastTime = now
        return
      }
      const dt = Math.min(64, Math.max(0, now - lastTime))
      lastTime = now

      let dirty = needsRenderRef.current
      if (engine.tick(dt)) {
        const snap = engine.getSnapshot()
        rig.applyPose(snap.currentPose)
        dirty = true
      }

      if (cameraTargetGoal.current) {
        const alpha = 1 - Math.exp(-dt * 0.0085)
        camera.position.lerp(cameraTargetGoal.current.pos, alpha)
        controls.target.lerp(cameraTargetGoal.current.target, alpha)
        if (
          camera.position.distanceTo(cameraTargetGoal.current.pos) < 0.015 &&
          controls.target.distanceTo(cameraTargetGoal.current.target) < 0.015
        ) {
          camera.position.copy(cameraTargetGoal.current.pos)
          controls.target.copy(cameraTargetGoal.current.target)
          cameraTargetGoal.current = null
        }
        dirty = true
      }

      // Only run OrbitControls damping when needed
      if (controlsActive || dirty) {
        controls.update()
      }

      if (dirty && renderer) {
        renderer.render(scene, camera)
        needsRenderRef.current = false
        fpsFrames++
        if (now - fpsWindowStart >= 1000) {
          setFps(Math.round((fpsFrames * 1000) / (now - fpsWindowStart)))
          fpsFrames = 0
          fpsWindowStart = now
        }
        if (showLabels) {
          updateProjectedLabels()
        }
      }
    }

    needsRenderRef.current = true
    rafId = window.requestAnimationFrame(loop)

    return () => {
      disposed = true
      window.cancelAnimationFrame(rafId)
      ro.disconnect()
      controls.removeEventListener('start', onControlStart)
      controls.removeEventListener('change', onControlChange)
      controls.removeEventListener('end', onControlEnd)
      controls.dispose()
      renderer?.domElement.removeEventListener('webglcontextlost', onContextLost)
      rig.dispose()
      plinthGeo.dispose()
      plinthMat.dispose()
      ringGeo.dispose()
      ringMat.dispose()
      renderer?.dispose()
      rigRef.current = null
      cameraRef.current = null
      controlsRef.current = null
    }
    // Re-init only when toggling 2D mode
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [force2D])

  const presetButtons: CameraPresetId[] =
    configuration === 'double_hand'
      ? ['doubleFront', 'threeQuarter', 'doubleTop', 'side', 'back']
      : ['front', 'threeQuarter', 'palm', 'side', 'back']

  if (force2D || webglError) {
    return (
      <div className="space-y-2">
        <Accessible2DHandDiagram
          pose={pose}
          step={step}
          gestureName={gestureName}
          reason={webglError ?? 'Manual 2D diagram mode active'}
        />
        {!webglError && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={onToggle2D}
              className="min-h-[36px] rounded-control border border-burgundy/30 bg-white px-3 text-xs font-semibold text-burgundy-dark hover:bg-burgundy-50"
            >
              Return to Interactive 3D Hand
            </button>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="relative overflow-hidden rounded-card border border-ochre/70 bg-[#F7F1E5] shadow-warm">
      {/* Top status bar inside viewport */}
      <div className="pointer-events-none absolute inset-x-3 top-3 z-10 flex flex-wrap items-center justify-between gap-2">
        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 rounded bg-white/90 px-2.5 py-1 text-[0.68rem] font-bold uppercase tracking-wider text-burgundy shadow-sm backdrop-blur-sm">
            <Sparkles className="h-3 w-3 text-ochre" aria-hidden="true" />
            Procedural 3D Hand
          </span>
          <span className="rounded bg-ink/75 px-2 py-1 text-[0.68rem] font-medium text-parchment-50">
            {configuration === 'double_hand' ? 'Double-Hand · Samyuta' : 'Single-Hand · Asamyuta'}
          </span>
          {fps !== null && (
            <span className="hidden rounded bg-white/85 px-2 py-1 text-[0.68rem] font-medium text-muted sm:inline-block" data-testid="hasta-fps">
              {fps} FPS
            </span>
          )}
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleLabels}
            aria-pressed={showLabels}
            className={cn(
              'inline-flex min-h-[32px] items-center gap-1 rounded-control border px-2.5 text-[0.72rem] font-semibold transition-colors',
              showLabels
                ? 'border-burgundy bg-burgundy text-white'
                : 'border-parchment-400 bg-white/90 text-ink hover:bg-white',
            )}
          >
            <Tag className="h-3 w-3" aria-hidden="true" />
            <span className="hidden xs:inline">Finger Labels</span>
          </button>
          <button
            type="button"
            onClick={onToggleAutoCamera}
            aria-pressed={autoCamera}
            title="Automatically suggest informative viewing angle per step"
            className={cn(
              'inline-flex min-h-[32px] items-center gap-1 rounded-control border px-2.5 text-[0.72rem] font-semibold transition-colors',
              autoCamera
                ? 'border-ochre bg-ochre-50 text-burgundy-dark'
                : 'border-parchment-400 bg-white/90 text-muted hover:bg-white',
            )}
          >
            {autoCamera ? <Eye className="h-3 w-3" aria-hidden="true" /> : <EyeOff className="h-3 w-3" aria-hidden="true" />}
            <span className="hidden sm:inline">Auto-View</span>
          </button>
          <button
            type="button"
            onClick={onToggle2D}
            className="inline-flex min-h-[32px] items-center rounded-control border border-parchment-400 bg-white/90 px-2.5 text-[0.72rem] font-semibold text-muted hover:bg-white hover:text-ink"
          >
            2D Mode
          </button>
        </div>
      </div>

      {/* 3D Canvas Container */}
      <div
        ref={containerRef}
        data-testid="hasta-3d-canvas"
        className={cn('w-full cursor-grab active:cursor-grabbing', compact ? 'h-[320px] sm:h-[380px]' : 'h-[360px] sm:h-[460px] lg:h-[520px]')}
      />

      {/* Projected 3D-tracked finger name overlay */}
      {showLabels && labels.length > 0 && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          {labels.map(
            (lbl) =>
              lbl.visible && (
                <span
                  key={lbl.id}
                  style={{ left: `${lbl.x}px`, top: `${lbl.y}px` }}
                  className={cn(
                    'absolute -translate-x-1/2 -translate-y-full rounded px-1.5 py-0.5 text-[0.65rem] font-bold shadow-sm',
                    lbl.highlighted
                      ? 'border border-ochre bg-burgundy text-parchment-50'
                      : 'border border-parchment-400 bg-white/90 text-ink',
                  )}
                >
                  {lbl.text}
                </span>
              ),
          )}
        </div>
      )}

      {/* Bottom camera preset controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-parchment-300 bg-parchment-50/95 px-3 py-2">
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Camera angle presets">
          {presetButtons.map((pid) => (
            <button
              key={pid}
              type="button"
              onClick={() => applyCameraPreset(pid)}
              className={cn(
                'min-h-[32px] rounded-control px-2.5 text-xs font-semibold transition-colors',
                activePreset === pid
                  ? 'bg-burgundy text-white'
                  : 'text-muted hover:bg-parchment-200 hover:text-ink',
              )}
            >
              {CAMERA_PRESETS[pid].label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 text-[0.72rem] text-muted">
          <span className="hidden md:inline">Drag to rotate · Scroll/pinch to zoom</span>
          <button
            type="button"
            onClick={() => applyCameraPreset(configuration === 'double_hand' ? 'doubleFront' : 'front')}
            className="inline-flex min-h-[32px] items-center gap-1 rounded-control border border-parchment-400 bg-white px-2.5 text-xs font-semibold text-ink hover:bg-parchment-200"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" /> Reset View
          </button>
        </div>
      </div>
    </div>
  )
}
