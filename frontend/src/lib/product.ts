import { useState } from 'react'
import { apiFetch } from './api'
import { jsonInit } from './upload'

export const field = 'mt-1 block min-h-11 w-full rounded-control border border-ochre bg-parchment-50 px-3 py-2'
export const panel = 'rounded-card border border-ochre bg-parchment-50 p-4 sm:p-5'
export const languages = { en: 'English', hi: 'हिन्दी', bn: 'বাংলা', or: 'ଓଡ଼ିଆ', mr: 'मराठी' }
export const arts = ['madhubani', 'warli', 'gond', 'pattachitra', 'kalamkari', 'pottery', 'bharatanatyam']
export const visualArts = ['madhubani', 'warli', 'gond', 'pattachitra', 'kalamkari', 'pottery']
export const danceTraditions = ['bharatanatyam']
export const artLabel = (slug: string) => (slug === 'bharatanatyam' ? 'Bharatanatyam (Classical Dance)' : slug[0].toUpperCase() + slug.slice(1))
export const rupees = (minor: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(minor / 100)
export const dateTime = (value: string) => new Date(value).toLocaleString()
export const displayStatus = (value: string) => value.replaceAll('_', ' ')

export function useProductAction(reload?: () => void) {
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState('')
  async function send<T = unknown>(path: string, method: 'POST' | 'PATCH' | 'PUT' | 'DELETE', data?: unknown, success = 'Saved.') {
    if (pending) return null
    setPending(true)
    setNotice('')
    try {
      const response = await apiFetch<T>(path, data === undefined ? { method } : jsonInit(method, data))
      setNotice(success)
      reload?.()
      return response ?? true
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'The request failed. Try again.')
      return null
    } finally {
      setPending(false)
    }
  }
  return { pending, notice, send }
}
