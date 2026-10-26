import type { ReactNode } from 'react'

import { AlertIcon } from './icons'

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="error-note">
      <AlertIcon />
      <span>{children}</span>
    </div>
  )
}
