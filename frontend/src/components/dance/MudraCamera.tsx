import { useCallback, useEffect, useRef, useState } from 'react'
import { Camera, CameraOff, RefreshCw, SwitchCamera } from 'lucide-react'

export function MudraCamera({
  gestureType = 'any',
  onCapture,
  onClose,
}: {
  gestureType?: string
  onCapture: (file: File) => void
  onClose: () => void
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const [facing, setFacing] = useState<'user' | 'environment'>('user')
  const [status, setStatus] = useState<'idle' | 'starting' | 'active' | 'error'>('idle')
  const [errorMessage, setErrorMessage] = useState('')
  const [mirrorPreview, setMirrorPreview] = useState(true)

  const stopTracks = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop()
      }
      streamRef.current = null
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
  }, [])

  const startCamera = useCallback(
    async (mode: 'user' | 'environment') => {
      stopTracks()
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setStatus('error')
        setErrorMessage('Camera access is not supported in this browser. Please upload a photograph instead.')
        return
      }
      setStatus('starting')
      setErrorMessage('')
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: mode }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        })
        streamRef.current = stream
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          await videoRef.current.play()
        }
        setStatus('active')
      } catch (err) {
        stopTracks()
        setStatus('error')
        const name = err instanceof DOMException ? err.name : ''
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setErrorMessage('Camera permission was denied. Allow camera access in your browser settings or upload a photo instead.')
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setErrorMessage('No camera device was detected on this machine. Upload a hand or full-body photo instead.')
        } else {
          setErrorMessage('Could not start the camera. Close other apps using the camera or upload a photo instead.')
        }
      }
    },
    [stopTracks],
  )

  useEffect(() => {
    void startCamera(facing)
    return () => {
      stopTracks()
    }
  }, [facing, startCamera, stopTracks])

  function captureFrame() {
    const video = videoRef.current
    if (!video || !video.videoWidth || !video.videoHeight) return
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    // Always capture the un-mirrored camera orientation so left/right hand semantics stay intact for inference.
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
    canvas.toBlob(
      (blob) => {
        if (!blob) return
        const file = new File([blob], `mudra-capture-${Date.now()}.jpg`, { type: 'image/jpeg' })
        stopTracks()
        onCapture(file)
      },
      'image/jpeg',
      0.92,
    )
  }

  return (
    <div className="space-y-3 rounded-card border border-burgundy/25 bg-ink p-4 text-white">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-bold uppercase tracking-wider text-ochre-light">Live Camera Capture · Static Frame</p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFacing((f) => (f === 'user' ? 'environment' : 'user'))}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-control border border-white/25 px-3 text-xs font-medium hover:bg-white/10"
          >
            <SwitchCamera className="h-4 w-4" aria-hidden="true" />
            {facing === 'user' ? 'Front' : 'Rear'}
          </button>
          <button
            type="button"
            onClick={() => {
              stopTracks()
              onClose()
            }}
            className="inline-flex min-h-[38px] items-center gap-1 rounded-control border border-white/25 px-3 text-xs font-medium hover:bg-white/10"
          >
            <CameraOff className="h-4 w-4" aria-hidden="true" /> Stop Camera
          </button>
        </div>
      </div>

      {status === 'error' ? (
        <div role="alert" className="rounded-control border border-terracotta-light/60 bg-terracotta-dark/40 p-4 text-sm">
          <p className="font-semibold">Camera unavailable</p>
          <p className="mt-1 text-xs leading-5 text-white/90">{errorMessage}</p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => void startCamera(facing)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-control bg-white px-3 text-xs font-semibold text-ink"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Try Again
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[38px] items-center rounded-control border border-white/40 px-3 text-xs font-semibold text-white"
            >
              Use Upload Instead
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="relative overflow-hidden rounded-control bg-black">
            <video
              ref={videoRef}
              playsInline
              muted
              className={`aspect-[4/3] w-full object-cover ${facing === 'user' && mirrorPreview ? '-scale-x-100' : ''}`}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-6 rounded-card border-2 border-dashed border-ochre/70"
            />
            {status === 'starting' && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/60 text-sm">
                Starting camera…
              </div>
            )}
          </div>

          <ul className="grid gap-1 text-[0.72rem] text-white/80 sm:grid-cols-2">
            <li>• Keep all fingers visible inside the guide.</li>
            <li>• Use a clear, plain background where possible.</li>
            <li>
              • {gestureType === 'double_hand' ? 'Include both hands together for this double-hand gesture.' : 'Move closer if your hand appears small.'}
            </li>
            <li>• Captured frame keeps true un-mirrored orientation for inference.</li>
          </ul>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            {facing === 'user' && (
              <label className="flex items-center gap-2 text-xs text-white/80">
                <input
                  type="checkbox"
                  checked={mirrorPreview}
                  onChange={(e) => setMirrorPreview(e.target.checked)}
                />
                Mirror preview only (un-mirrored capture)
              </label>
            )}
            <button
              type="button"
              disabled={status !== 'active'}
              onClick={captureFrame}
              className="ml-auto inline-flex min-h-[44px] items-center gap-2 rounded-control bg-burgundy px-5 text-sm font-semibold text-white hover:bg-burgundy-light disabled:opacity-50"
            >
              <Camera className="h-4 w-4" aria-hidden="true" /> Capture Static Image
            </button>
          </div>
        </>
      )}
    </div>
  )
}
