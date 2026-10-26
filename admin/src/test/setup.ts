import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

import { setSession } from '../auth/session'

// jsdom'da yok: görüntüleyicinin geçici dosya adresleri.
let counter = 0
Object.assign(URL, { createObjectURL: () => `blob:test/${++counter}`, revokeObjectURL: () => {} })

afterEach(() => {
  cleanup()
  setSession(null)
  window.location.hash = ''
  vi.unstubAllGlobals()
})
