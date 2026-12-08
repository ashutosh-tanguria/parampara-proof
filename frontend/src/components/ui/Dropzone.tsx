import { useId, useRef, useState, type DragEvent } from 'react'
import { UploadCloud } from 'lucide-react'
import { useLanguage, type Label } from '../../lib/language'
import { cn } from '../../lib/cn'
import { MAX_UPLOAD_MB } from '../../lib/validate'

interface Props {
  onFile: (file: File) => void
  disabled?: boolean
  error?: string | null
  camera?: boolean
}

export function Dropzone({ onFile, disabled, error, camera }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const cameraInput = useRef<HTMLInputElement>(null)
  const inputId = useId()
  const errId = `${inputId}-error`
  const { t, language } = useLanguage()
  const translatedError = error && ['Unsupported file type. Please upload a JPG, PNG or WEBP image.', 'This file is empty.', 'We could not read this image. It may be corrupted.', 'This image is larger than 10 MB. Please choose a smaller file.'].includes(error) ? t(error as Label) : error

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setOver(false)
    if (disabled) return
    const f = e.dataTransfer.files?.[0]
    if (f) onFile(f)
  }

  return (
    <div lang={language}>
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
        className={cn(
          'flex flex-col items-center justify-center rounded-card border-2 border-dashed px-4 py-10 text-center transition-colors',
          over ? 'border-terracotta bg-terracotta-50' : 'border-parchment-400 bg-parchment-200',
          error && 'border-terracotta',
        )}
      >
        <UploadCloud className="mb-3 h-10 w-10 text-terracotta-dark" aria-hidden="true" />
        <p className="font-semibold">{t('Drag and drop your image here')}</p>
        <p className="my-1 text-sm text-muted">or</p>
        <button
          type="button"
          disabled={disabled}
          onClick={() => input.current?.click()}
          className="min-h-[44px] rounded-control bg-terracotta px-5 py-2.5 text-sm font-semibold text-white hover:bg-terracotta-hover disabled:opacity-50"
        >
          {t('Choose a file')}
        </button>
        <label htmlFor={inputId} className="sr-only">
          Artwork image file
        </label>
        <input
          ref={input}
          id={inputId}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          tabIndex={-1}
          disabled={disabled}
          aria-describedby={error ? errId : undefined}
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) onFile(f)
            e.target.value = ''
          }}
        />
        {camera && <div className="mt-2 md:hidden">
          <button type="button" disabled={disabled} onClick={() => cameraInput.current?.click()} className="min-h-11 px-3 text-sm font-semibold text-terracotta-dark underline">{t('Take a photo')}</button>
          <input ref={cameraInput} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" className="hidden" aria-label={t('Take a photo')} onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) onFile(f)
            e.target.value = ''
          }} />
        </div>}
        <p className="mt-3 text-xs text-muted">JPEG · PNG · WebP · {MAX_UPLOAD_MB} MB {language === 'hi' ? 'तक' : 'max'}</p>
      </div>
      {error && (
        <p id={errId} role="alert" className="mt-2 text-sm font-medium text-terracotta-dark">
          {translatedError}
        </p>
      )}
    </div>
  )
}
