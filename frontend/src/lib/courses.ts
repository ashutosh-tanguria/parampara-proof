export const COURSE_API = '/api/courses'
export const levels = ['beginner', 'intermediate', 'advanced'] as const

export type Course = {
  id: string; creator_id: number; instructor: string; title: string; summary: string; description: string
  art_form: string; language: string; level: typeof levels[number]; objectives: string; prerequisites: string
  materials: string; minutes: number; price_minor: number; rights_confirmed: boolean; lessons: number
  state: 'draft' | 'published' | 'archived'
}

export type LessonSummary = { id: string; module: string; position: number; title: string; preview: boolean }

export type CourseLesson = LessonSummary & {
  instructions: string; steps: string[]; youtube_id: string | null; video_start: number | null; video_end: number | null
  video_credit: string; project_id: string | null; assignment: string
}

export type CourseDetails<T = LessonSummary> = {
  course: Course; lessons: T[]; owner: boolean; enrolled: boolean; completed: string[]; checkout: string
}
