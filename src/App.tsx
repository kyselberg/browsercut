import { onMount } from 'solid-js'
import type { Component } from 'solid-js'
import { BrowserCompatCheck } from './components/shared/BrowserCompatCheck'
import { DbLoadingGate } from './components/shared/DbLoadingGate'
import { AppErrorBoundary } from './components/shared/ErrorBoundary'
import { initializeDatabase } from './lib/db-init'

const App: Component = () => {
  onMount(() => {
    void initializeDatabase()
  })

  return (
    <AppErrorBoundary>
      <BrowserCompatCheck>
        <DbLoadingGate>
          <div class="min-h-screen bg-gray-900 text-white flex items-center justify-center">
            <p class="text-gray-400">BrowserCut — ready</p>
          </div>
        </DbLoadingGate>
      </BrowserCompatCheck>
    </AppErrorBoundary>
  )
}

export default App
