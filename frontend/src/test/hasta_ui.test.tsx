import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import HastaStudioPage from '../pages/dance/HastaStudioPage'
import type { GesturesPayload } from '../lib/mudra'
import type { HastaOverviewPayload } from '../lib/hasta/types'

const MOCK_CATALOG: GesturesPayload = {
  total: 3,
  catalog_total: 50,
  single_hand_total: 29,
  double_hand_total: 21,
  gestures: [
    {
      id: 'mudra-27-mayura',
      class_index: 27,
      slug: 'mayura',
      model_label: 'Mayura',
      display_name: 'Mayura',
      alternative_names: ['Mayuram', 'Peacock'],
      gesture_type: 'single_hand',
      sanskrit_term: 'मयूर (Mayura)',
      traditional_meaning: 'Peacock',
      description: 'Ring fingertip joins thumb tip while index, middle, and little fingers extend.',
      construction_steps: ['Open hand', 'Touch ring fingertip to thumb tip', 'Extend other fingers'],
      self_check_guidance: ['Confirm thumb touches ring finger.'],
      cultural_uses: ['Peacock', 'Applying tilaka'],
      difficulty: 'beginner',
      related_slugs: ['tripathaka'],
      references: [{ title: 'Abhinaya Darpana', url: 'https://archive.org/details/mirrorofgestureb00nandrich', attribution: 'Internet Archive' }],
      recognition_supported: true,
      reference_image_url: null,
      reference_image_status: 'pending_licensed_reference',
      reference_image_note: 'Pending licensed photography.',
      review_status: 'team_curated_pending_practitioner_review',
    },
    {
      id: 'mudra-01-anjali',
      class_index: 1,
      slug: 'anjali',
      model_label: 'Anjali',
      display_name: 'Anjali',
      alternative_names: ['Namaskara'],
      gesture_type: 'double_hand',
      sanskrit_term: 'अञ्जलि (Anjali)',
      traditional_meaning: 'Salutation and reverence',
      description: 'Two Pataka palms joined smoothly together.',
      construction_steps: ['Form Pataka in both hands', 'Bring palms together'],
      self_check_guidance: ['Keep palms flat against each other.'],
      cultural_uses: ['Salutation'],
      difficulty: 'beginner',
      related_slugs: ['kapotham'],
      references: [{ title: 'Abhinaya Darpana', url: 'https://archive.org/details/mirrorofgestureb00nandrich', attribution: 'Internet Archive' }],
      recognition_supported: true,
      reference_image_url: null,
      reference_image_status: 'pending_licensed_reference',
      reference_image_note: 'Pending licensed photography.',
      review_status: 'team_curated_pending_practitioner_review',
    },
    {
      id: 'mudra-05-berunda',
      class_index: 5,
      slug: 'berunda',
      model_label: 'Berunda',
      display_name: 'Bherunda',
      alternative_names: ['Berunda', 'Two-Headed Bird'],
      gesture_type: 'double_hand',
      sanskrit_term: 'भेरुण्ड (Bherunda)',
      traditional_meaning: 'Mythical two-headed bird',
      description: 'Two Kapittha hands crossed at the wrists.',
      construction_steps: ['Form Kapittha in both hands', 'Cross wrists together'],
      self_check_guidance: ['Keep both hands in frame.'],
      cultural_uses: ['Mythical bird'],
      difficulty: 'intermediate',
      related_slugs: ['kapith'],
      references: [{ title: 'Abhinaya Darpana', url: 'https://archive.org/details/mirrorofgestureb00nandrich', attribution: 'Internet Archive' }],
      recognition_supported: true,
      reference_image_url: null,
      reference_image_status: 'pending_licensed_reference',
      reference_image_note: 'Pending licensed photography.',
      review_status: 'team_curated_pending_practitioner_review',
    },
  ],
}

const MOCK_OVERVIEW: HastaOverviewPayload = {
  animated_slugs: ['mayura', 'anjali'],
  animated_total: 14,
  catalog_total: 50,
  pathways: [
    {
      id: 'single-hand-essentials',
      title: 'Single-Hand Essentials',
      subtitle: 'Core single-hand mudras',
      module_id: 'mod-2',
      difficulty: 'beginner',
      gestures: ['mayura'],
    },
  ],
  progress: {},
  recent: [],
  completed_demos: [],
  recommended_next: 'mayura',
}

describe('HastaStudioPage interactive UI and fallbacks', () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    fetchMock.mockReset()
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString()
      if (url.includes('/api/mudra/gestures')) {
        return Promise.resolve(new Response(JSON.stringify(MOCK_CATALOG), { status: 200 }))
      }
      if (url.includes('/api/mudra/hasta-studio/overview')) {
        return Promise.resolve(new Response(JSON.stringify(MOCK_OVERVIEW), { status: 200 }))
      }
      if (url.includes('/api/mudra/hasta-studio/progress')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              gesture_slug: 'mayura',
              last_step_index: 1,
              completed_steps: [1],
              demo_completed: false,
              follow_along_completed: false,
              animated: true,
            }),
            { status: 200 },
          ),
        )
      }
      if (url.includes('/api/mudra/coach') && init?.method === 'POST') {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              domain: 'dance',
              tradition: 'bharatanatyam',
              response: 'For Mayura Step 2, curve your ring finger forward toward the thumb.',
              provider: 'local',
              suggestions: ['How can I remember Mayura?'],
              source_ids: ['hasta-mayura-step-2'],
              sources: [{ id: 'hasta-mayura-step-2', title: 'Mayura · Step 2', url: '/dance/bharatanatyam/hasta-studio/mayura', attribution: 'Abhinaya Darpana', review_status: 'team-curated' }],
              mentioned_mudras: [{ slug: 'mayura', model_label: 'Mayura', display_name: 'Mayura' }],
              lesson: null,
              limitations: [],
            }),
            { status: 200 },
          ),
        )
      }
      return Promise.resolve(new Response(JSON.stringify({}), { status: 200 }))
    })
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  function renderStudio(route = '/dance/bharatanatyam/hasta-studio/mayura') {
    return render(
      <MemoryRouter initialEntries={[route]}>
        <Routes>
          <Route path="/dance/bharatanatyam/hasta-studio" element={<HastaStudioPage />} />
          <Route path="/dance/bharatanatyam/hasta-studio/:gestureSlug" element={<HastaStudioPage />} />
        </Routes>
      </MemoryRouter>,
    )
  }

  it('renders Mayura with WebGL-unavailable accessible 2D fallback, step progression, and step-aware AI Coach', async () => {
    const user = userEvent.setup()
    renderStudio('/dance/bharatanatyam/hasta-studio/mayura')

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Mayura/i })).toBeInTheDocument()
    })

    // In jsdom (no WebGL), HastaViewport3D gracefully renders Accessible 2D Reference View
    expect(screen.getByTestId('hasta-2d-fallback')).toBeInTheDocument()
    expect(screen.getByText(/Step 1 of 5/i)).toBeInTheDocument()

    // Advance to Step 2 and verify instructions + finger highlights update
    await user.click(screen.getByRole('button', { name: /^Next$/i }))
    expect(screen.getByText(/Step 2 of 5/i)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /Bring the Ring Finger Forward/i })).toBeInTheDocument()

    // Switch to AI Coach tab and send a step-aware question
    await user.click(screen.getByRole('tab', { name: /AI Coach/i }))
    await user.click(screen.getByRole('button', { name: /Which finger should I move now\?/i }))
    await waitFor(() => {
      expect(screen.getByText(/curve your ring finger forward toward the thumb/i)).toBeInTheDocument()
    })
  })

  it('switches to double-hand Anjali, Test Yourself recall mode, and text-only Bherunda fallback', async () => {
    const user = userEvent.setup()
    renderStudio('/dance/bharatanatyam/hasta-studio/anjali')

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Anjali/i })).toBeInTheDocument()
    })
    expect(screen.getByRole('heading', { name: /Form Pataka in Both Hands/i })).toBeInTheDocument()

    // Switch to Test Yourself mode -> hides demonstration until revealed
    await user.click(screen.getByRole('tab', { name: /Test Yourself/i }))
    expect(screen.getByTestId('hasta-test-hidden')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Reveal 3D Demonstration/i }))
    expect(screen.queryByTestId('hasta-test-hidden')).not.toBeInTheDocument()

    // Switch back to Learn and select Bherunda (non-animated reference-only mudra)
    await user.click(screen.getByRole('tab', { name: /^Learn$/i }))
    await user.click(screen.getByRole('button', { name: /Bherunda/i }))
    await waitFor(() => {
      expect(screen.getByTestId('hasta-reference-only')).toBeInTheDocument()
    })
    expect(screen.getByText(/3D Animation Pending Review/i)).toBeInTheDocument()
  })
})
