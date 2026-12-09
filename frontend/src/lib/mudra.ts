import { apiFetch, ANALYZE_TIMEOUT_MS } from './api'
import { jsonInit } from './upload'

export interface MudraReference {
  title: string
  url: string
  attribution: string
}

export interface MudraRecord {
  id: string
  class_index: number
  slug: string
  model_label: string
  display_name: string
  alternative_names: string[]
  gesture_type: 'single_hand' | 'double_hand' | 'unknown'
  sanskrit_term: string
  traditional_meaning: string
  description: string
  construction_steps: string[]
  self_check_guidance: string[]
  cultural_uses: string[]
  difficulty: string
  related_slugs: string[]
  references: MudraReference[]
  recognition_supported: boolean
  reference_image_url: string | null
  reference_image_status: string
  reference_image_note: string
  review_status: string
  saved?: boolean
  studied?: boolean
  related?: { slug: string; model_label: string; display_name: string; gesture_type: string; traditional_meaning: string }[]
  lessons?: { id: string; title: string; module_title: string; minutes: number }[]
}

export interface GesturesPayload {
  total: number
  catalog_total: number
  single_hand_total: number
  double_hand_total: number
  gestures: MudraRecord[]
}

export interface DanceModule {
  id: string
  number: number
  title: string
  summary: string
}

export interface DanceQuizItem {
  id: string
  question: string
  options: string[]
  correct_index: number
  explanation: string
}

export interface DanceLesson {
  id: string
  module_id: string
  module_number: number
  module_title: string
  order: number
  title: string
  stage: string
  difficulty: string
  minutes: number
  summary: string
  objectives: string[]
  sections: { heading: string; body: string }[]
  practice_exercise: {
    title: string
    instructions: string
    self_check: string
    target_mudras: string[]
  }
  quiz: DanceQuizItem[]
  related_mudras: string[]
  sources: MudraReference[]
  next_lesson_id: string | null
}

export interface DanceLessonProgress {
  saved: boolean
  completed: boolean
  practised: boolean
  quiz_correct: number
  quiz_total: number
  viewed_at: string | null
}

export interface DanceLessonsPayload {
  modules: DanceModule[]
  lessons: DanceLesson[]
  progress: Record<string, DanceLessonProgress>
}

export interface CropBox {
  x: number
  y: number
  w: number
  h: number
}

export interface DetectedHand {
  index: number
  handedness: string
  score: number
  box: CropBox
  pixel_width: number
  pixel_height: number
  clipped_edges: string[]
  landmarks: { x: number; y: number }[]
  source: string
}

export interface LocalizationResponse {
  domain: string
  tradition: string
  expected_gesture_type: string
  detector_available: boolean
  detector_source: string
  image_width: number
  image_height: number
  framing: 'close_up_hand' | 'upper_body' | 'full_body' | 'unknown'
  hands_detected: number
  people_detected: number
  multi_person_ambiguous: boolean
  hands: DetectedHand[]
  combined_box: CropBox | null
  recommended_box: CropBox | null
  recommended_mode: 'original_hand_image' | 'automatic_hand_crop' | 'manual_hand_crop'
  quality_status: string
  blur_score: number
  brightness: number
  warnings: string[]
  guidance: string[]
  localization_ms: number
}

export interface MudraPrediction {
  rank: number
  class_index: number
  model_label: string
  slug: string
  display_name: string
  gesture_type: string
  traditional_meaning: string
  raw_score: number
  provisional_temperature_score: number
  convnext_score: number
  efficientnet_score: number
}

export interface MudraAnalysisResponse {
  id: string
  domain: string
  tradition: string
  model_version: string
  practice_mode: string
  intended_gesture: string | null
  intended_slug: string | null
  predicted_gesture: string
  predicted_slug: string | null
  predicted_display_name: string
  predictions: MudraPrediction[]
  crop_preview_url: string
  crop_box: CropBox | null
  input: {
    mode: string
    framing: string
    hands_detected: number
    people_detected: number
    multi_person_ambiguous: boolean
    quality_status: string
    blur_score: number
    brightness: number
    warnings: string[]
    guidance: string[]
    detector_available: boolean
    hands: DetectedHand[]
    analysis_width: number
    analysis_height: number
  }
  assessment: {
    status: string
    summary: string
    matched_target: boolean
    abstained: boolean
    calibration_verified: boolean
    models_agree: boolean
    convnext_top1: string
    efficientnet_top1: string
    raw_top_score: number
    provisional_temperature_score: number
    provisional_threshold: number
    fusion_method: string
  }
  educational_guidance: string[]
  source_ids: string[]
  limitations: string[]
  timings_ms: Record<string, number>
  created_at: string
}

export interface MudraPracticeAttempt {
  id: string
  mode: string
  target_gesture: string | null
  predicted_gesture: string | null
  predictions: MudraPrediction[]
  input_mode: string
  hands_detected: number
  quality_status: string
  assessment_status: string
  matched_target: boolean
  abstained: boolean
  calibration_verified: boolean
  model_version: string
  crop_preview_url: string | null
  reflection: string
  created_at: string
}

export interface DanceProgressSummary {
  lessons_completed: number
  lessons_total: number
  gestures_studied: number
  gestures_total: number
  saved_mudras: { slug: string; display_name: string; model_label: string; gesture_type: string }[]
  studied_slugs?: string[]
  practice_attempts: number
  recognition_matches: number
  quizzes_completed: number
  completed_lesson_ids: string[]
  recent_attempts: {
    id: string
    mode: string
    target_gesture: string | null
    predicted_gesture: string | null
    assessment_status: string
    matched_target: boolean
    abstained: boolean
    created_at: string
  }[]
  next_lesson: { id: string; title: string; module_title: string }
  hasta_studio?: {
    demos_completed: number
    animated_total: number
    recent_gestures: {
      slug: string
      display_name: string
      model_label: string
      last_step_index: number
      completed_steps_count: number
      demo_completed: boolean
      follow_along_completed: boolean
      updated_at: string
    }[]
    recommended_next: string
  }
}

export interface DanceCoachResponse {
  domain: string
  tradition: string
  response: string
  provider: 'local' | 'external' | 'local_fallback'
  suggestions: string[]
  source_ids: string[]
  sources: { id: string; title: string; url: string; attribution: string; review_status: string }[]
  mentioned_mudras: { slug: string; model_label: string; display_name: string }[]
  lesson: { id: string; title: string } | null
  limitations: string[]
}

export interface MudraModelInfo {
  model_version: string
  status: string
  deployment_status: string
  calibration_verified: boolean
  fusion_method: string
  models: { arch: string; timm: string; mean: number[]; std: number[]; sha256: string }[]
  input_size: number
  letterbox_gray: number
  num_classes: number
  single_hand_classes: number
  double_hand_classes: number
  reported_metrics: {
    accuracy: number
    balanced_accuracy: number
    macro_f1: number
    top3_accuracy: number
    coverage: number
    accepted_accuracy: number
    ece: number
    n: number
  }
  evaluation_scope: string
  dataset: {
    original_source: string
    huggingface_repo: string
    revision: string
    publisher_reported_images: number
    volunteers: number
    license_note: string
  }
  production_promotion_blockers: string[]
  hand_localizer: { available: boolean; source: string; pose_assist_available: boolean }
  runtime_health: { status: string; model_state: string; model_loaded: boolean; error: string | null }
}

export async function localizeMudraImage(file: File | Blob, expectedGesture?: string): Promise<LocalizationResponse> {
  const form = new FormData()
  form.append('image', file, file instanceof File ? file.name : 'capture.jpg')
  if (expectedGesture) form.append('expected_gesture', expectedGesture)
  return apiFetch<LocalizationResponse>('/api/mudra/localize', { method: 'POST', body: form }, ANALYZE_TIMEOUT_MS)
}

export async function analyzeMudraImage(
  file: File | Blob,
  opts: {
    targetGesture?: string
    inputMode?: 'auto' | 'original_hand_image' | 'automatic_hand_crop' | 'manual_hand_crop'
    practiceMode?: 'guided_practice' | 'free_recognition' | 'recall_challenge' | 'reference_study'
    crop?: CropBox | null
    handIndex?: number | null
  } = {},
): Promise<MudraAnalysisResponse> {
  const form = new FormData()
  form.append('image', file, file instanceof File ? file.name : 'capture.jpg')
  if (opts.targetGesture) form.append('target_gesture', opts.targetGesture)
  if (opts.inputMode) form.append('input_mode', opts.inputMode)
  if (opts.practiceMode) form.append('practice_mode', opts.practiceMode)
  if (opts.crop) {
    form.append('crop_x', String(opts.crop.x))
    form.append('crop_y', String(opts.crop.y))
    form.append('crop_w', String(opts.crop.w))
    form.append('crop_h', String(opts.crop.h))
  }
  if (opts.handIndex !== undefined && opts.handIndex !== null) {
    form.append('hand_index', String(opts.handIndex))
  }
  return apiFetch<MudraAnalysisResponse>('/api/mudra/analyze', { method: 'POST', body: form }, ANALYZE_TIMEOUT_MS)
}

export async function saveMudraState(slug: string, payload: { saved?: boolean; studied?: boolean }) {
  return apiFetch<{ slug: string; saved: boolean; studied: boolean }>(
    `/api/mudra/gestures/${slug}/save`,
    jsonInit('POST', payload),
  )
}

export async function saveDancePractice(payload: {
  attempt_id?: string
  reflection?: string
  activity_type?:
    | 'reflection'
    | 'flashcard'
    | 'identify_quiz'
    | 'recall'
    | 'compare'
    | 'knowledge_quiz'
    | 'hasta_demo'
    | 'hasta_follow_along'
    | 'hasta_test'
  gesture_slug?: string
  lesson_id?: string
  score?: number
  total?: number
}) {
  return apiFetch<{ ok: boolean; id: string }>('/api/mudra/practice', jsonInit('POST', payload))
}

export async function updateHastaProgress(payload: {
  gesture_slug: string
  step_index?: number
  completed_step_index?: number
  demo_completed?: boolean
  follow_along_completed?: boolean
  opened?: boolean
}) {
  return apiFetch<{
    gesture_slug: string
    last_step_index: number
    completed_steps: number[]
    demo_completed: boolean
    follow_along_completed: boolean
    animated: boolean
  }>('/api/mudra/hasta-studio/progress', jsonInit('POST', payload))
}

export async function deleteDanceAttempt(attemptId: string) {
  return apiFetch<void>(`/api/mudra/practice/${attemptId}`, { method: 'DELETE' })
}

export async function askDanceCoach(payload: {
  message: string
  gesture_slug?: string
  lesson_id?: string
  attempt_id?: string
  allow_external?: boolean
  feature?: string
  current_step_index?: number
  current_step_id?: string
  current_step_title?: string
  current_instruction?: string
  highlighted_fingers?: string[]
  landmark_observations?: string[]
}): Promise<DanceCoachResponse> {
  return apiFetch<DanceCoachResponse>('/api/mudra/coach', jsonInit('POST', payload), 45000)
}
