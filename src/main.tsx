import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx' 
import { EditorErrorBoundary } from './components/system/editor-error-boundary'
import { AuthProvider } from './context/auth-context'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <EditorErrorBoundary>
      <AuthProvider>
        <App />
      </AuthProvider>
    </EditorErrorBoundary>
  </StrictMode>,
)
