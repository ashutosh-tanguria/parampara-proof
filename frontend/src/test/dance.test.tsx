import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import HomePage from '../pages/HomePage'
import AboutPage from '../pages/AboutPage'
import { LanguageProvider } from '../lib/language'

vi.mock('../lib/hooks', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/hooks')>()
  return {
    ...actual,
    useApi: (url: string | null) => {
      if (url === '/api/mudra/model-info') {
        return {
          data: {
            model_version: 'mudra_v2',
            status: 'experimental candidate; not production approved',
            num_classes: 50,
            reported_metrics: {
              accuracy: 0.943419,
              balanced_accuracy: 0.966991,
              macro_f1: 0.958912,
              top3_accuracy: 0.982077,
              coverage: 0.970128,
              accepted_accuracy: 0.957435,
              ece: 0.014868,
              n: 5691,
            },
          },
          loading: false,
          error: null,
          reload: () => {},
        }
      }
      return { data: null, loading: false, error: null, reload: () => {} }
    },
  }
})

describe('Phase 10 Multi-Domain Cultural Learning UI', () => {
  it('renders both Visual Arts and Classical Dance pathways on the Homepage', () => {
    render(
      <LanguageProvider>
        <MemoryRouter>
          <HomePage />
        </MemoryRouter>
      </LanguageProvider>,
    )
    expect(screen.getByText(/Learn, Practise and Preserve/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Explore Visual Arts/i })).toHaveAttribute('href', '/art-forms')
    expect(screen.getByRole('link', { name: /Explore Dance/i })).toHaveAttribute('href', '/dance/bharatanatyam')
  })

  it('renders both CLIP Visual Arts and V2 Bharatanatyam model cards accurately on AboutPage', () => {
    render(
      <LanguageProvider>
        <MemoryRouter>
          <AboutPage />
        </MemoryRouter>
      </LanguageProvider>,
    )
    expect(screen.getByText(/CLIP ViT-B\/32 \+ Logistic Regression/i)).toBeInTheDocument()
    expect(screen.getByText(/ConvNeXt-Tiny \+ EfficientNetV2-S Ensemble/i)).toBeInTheDocument()
    expect(screen.getByText('95.74%')).toBeInTheDocument()
    expect(screen.getByText('98.21%')).toBeInTheDocument()
    expect(screen.getByText('94.34%')).toBeInTheDocument()
  })
})
