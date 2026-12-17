import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@/styles/index.css'
// Read a failed Google sign-in from the address before routing changes it.
import '@/features/authentication/google'
import { App } from '@/app/App'
import { installProblemReporting } from '@/services/problems/report'

const root = document.getElementById('root')
if (!root) throw new Error('Root element #root not found')

installProblemReporting()

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
