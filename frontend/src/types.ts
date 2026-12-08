export type FeatureStatus = 'present' | 'weak' | 'unsure' | 'manual_review'

export interface KeyCharacteristic {
  id: string
  title: string
  description: string
  tip: string
  status?: FeatureStatus
}

export interface ArtFormSummary {
  slug: string
  name: string
  subtitle: string
  category: string
  /** Key into imageManifest, or null when no suitable image exists (pattern placeholder is shown). */
  image_slug: string | null
  automated_supported: boolean
  origin: string
  quote?: string
  overview?: string
}

export interface GalleryItem {
  title: string
  image_slug: string
}

export interface SourceLink { title: string; url: string }

export interface ArtFormDetail {
  slug: string
  name: string
  image_slug: string | null
  automated_supported: boolean
  origin: string
  quote: string
  overview: string
  key_characteristics: KeyCharacteristic[]
  materials_and_techniques: string[]
  common_mistakes: string[]
  next_exercise: string
  gallery: GalleryItem[]
  region: string
  cultural_context: string
  sources: SourceLink[]
}

export interface AreaForImprovement {
  feature: string
  issue: string
  why_it_matters: string
  fix: string
}

export interface AnalysisReport {
  hybrid_report?: HybridReport
  advanced_analysis?: AdvancedAnalysis
  experimental_model?: 'v4'
  uncertain_prediction?: boolean
  id: string
  image_url: string
  target_art_form: string
  target_name: string
  automated_supported: boolean
  model_version: string
  probabilities: Record<string, number>
  predicted_art_form: string | null
  /** Probability the model gives to the chosen style (0 to 1). A style-similarity estimate, not a quality score. */
  style_match_score: number
  overall_score: null
  overall_assessment: string
  style_match_comment: string
  looks_like_artwork: boolean
  confidence_note: string
  warnings: string[]
  strengths: string[]
  areas_for_improvement: AreaForImprovement[]
  feature_checks: KeyCharacteristic[]
  next_exercise: string
  reference_image_slug: string | null
  user_note?: string | null
  language?: string
  created_at?: string
}

export interface Lesson {
  id: string
  title: string
  art_form: string
  summary: string
  status: 'available'
  stage: string
  minutes: number
  materials: string[]
  steps: string[]
  technique_note: string
  practice: string
  sources: SourceLink[]
  automated_supported: boolean
}

export interface LessonsPayload {
  lessons: Lesson[]
  common_mistakes: Array<{ art_form: string; mistake: string; fix: string }>
  practice_exercises: Array<{ id: string; title: string; art_form: string; steps: string }>
  tips: Array<{ art_form: string; tip: string }>
}

export interface CommunityPost {
  author_id?: number
  saved_by_me?: boolean
  id: string
  title: string
  art_form: string
  artist: string
  image_slug: string | null
  image_url: string | null
  created_at: string
  likes: number
  comments: number
  is_sample: boolean
  is_mine?: boolean
  liked_by_me?: boolean
}

export interface ChatMessage {
  id: string
  sender: 'user' | 'assistant'
  text: string
  suggestions?: string[]
  references?: string[]
  artForm?: string
  sources?: SourceLink[]
  lesson?: { id: string; title: string } | null
  provider?: ChatReply['provider']
  contextNotice?: string
  error?: boolean
  details?: ChatReply
}

export interface CoachPreferences {
  language: 'auto' | 'en' | 'hi'
  level: 'beginner' | 'familiar' | 'intermediate' | 'exploring'
  goal: string
  minutes: number | null
}

export interface CoachPractice {
  id: string
  title: string
  objective: string
  materials: string[]
  activity: string
  self_check: string
  review: string
  lesson_id: string
  session: number | null
  minutes: number | null
}

export interface CoachObservation {
  id: string
  label: string
  value: string
  status: string
  limitations: string[]
}

export interface ChatReply {
  intent: 'explain' | 'artwork' | 'compare' | 'practice' | 'plan' | 'unsupported'
  topic: string
  language: 'en' | 'hi'
  observations_used: CoachObservation[]
  practice_exercises: CoachPractice[]
  recommended_lessons: { id: string; title: string }[]
  uncertainty: string[]
  reference_artworks: { id: string; title: string; image_url: string; source_url: string; attribution: string; licence: string; licence_url: string }[]
  evidence: { document_id: string; title: string; source_url: string; review_status: string }[]
  response: string
  art_form: string
  art_name: string
  sources: SourceLink[]
  lesson: { id: string; title: string } | null
  provider: 'local' | 'external' | 'local_fallback'
  context_notice?: string
  suggestions: string[]
  references: string[]
}

export interface HealthPayload {
  status: string
  version: string
  model_loaded: boolean
  clip_model: string | null
  sklearn_version: string | null
  classes: string[]
  model_version: string | null
  error?: string | null
}

export interface CreditRow {
  title: string
  source_url: string
  license: string
  author: string
  art: string
}

export interface HistoryEntry {
  id: string
  art_form: string
  target_name: string
  style_match: number | null
  created_at: string
  image_url: string
}

export interface ApiErrorBody {
  error: { code: string; message: string }
}

export interface Swatch { hex: string; proportion: number }

export interface AdvancedEvidence {
  feature_id: string
  category: 'image_quality' | 'colour' | 'style' | 'feature' | 'reference' | 'practice'
  observation: string
  method: string
  evidence_type: 'computed_image_property' | 'classification_prediction' | 'preliminary_feature_signal' |
    'reference_similarity' | 'curated_educational_guidance' | 'experimental_observation' |
    'learner_self_assessment' | 'practitioner_assessment' | 'validated_feature_observation'
  validation_status: 'technically_tested' | 'preliminary' | 'experimental' | 'curated' | 'self_reported' | 'practitioner_validated'
  applicability: 'applicable' | 'unable_to_assess'
  limitations: string[]
  source_references: string[]
  related_lesson_ids: string[]
}

export interface VisualReference {
  id: string
  art_form: string
  title: string
  artist: string | null
  attribution: string
  licence: string
  licence_url: string
  source_url: string
  image_url: string
  note: string
  generated: false
  related_lesson_id: string
  palette: Swatch[]
}

export interface AdvancedAnalysis {
  schema_version: '1.0'
  policy_version: 'educational-1.0'
  state: 'style_estimate' | 'uncertain_style' | 'artwork_unconfirmed' | 'insufficient_visibility' | 'guided_review' | 'assessment_unavailable'
  quality: {
    width: number; height: number; mean_luminance: number; contrast: number; dark_fraction: number;
    light_fraction: number; sharpness: number; limited_visibility: boolean; guidance: string[]
  }
  palette: Swatch[]
  palette_unlisted_proportion: number
  evidence: AdvancedEvidence[]
  references: VisualReference[]
  guidance: { exercise: string; self_check: string; lesson_id: string; lesson_title: string; based_on: string[] }
}

export interface Teaching {
  id: string
  title: string
  text: string
  sources: { title: string; url: string }[]
}

export interface HybridReport {
  evidence: {
    intended_art_form: string
    predicted_art_form: string | null
    class_probabilities: Record<string, number>
    model_version: string | null
    confidence_warning: string | null
    assessment_status: string
    limitations: string[]
    reference_ids: string[]
    capture_guidance: string[]
    measured_palette: { hex: string; proportion: number }[]
  }
  practice: (CoachPractice & { difficulty: string })[]
  teaching: Teaching[]
  next_upload: string
  external_available: boolean
  enhancement?: { status: 'local_fallback' } | {
    status: 'ai_assisted'; explanation: string; next_steps?: string[]; teaching: Teaching; exercise: CoachPractice; includes_observations?: boolean
  } | null
}
