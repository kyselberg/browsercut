import { Switch, Match, onMount } from 'solid-js'
import type { Component } from 'solid-js'
import { BrowserCompatCheck } from './components/shared/BrowserCompatCheck'
import { DbLoadingGate } from './components/shared/DbLoadingGate'
import { AppErrorBoundary } from './components/shared/ErrorBoundary'
import { AppShell } from './components/layout/AppShell'
import { ProjectList } from './components/project/ProjectList'
import { currentView } from './stores/ui-store'
import { initializeDatabase } from './lib/db-init'

const App: Component = () => {
  onMount(() => {
    void initializeDatabase()
  })

  return (
    <AppErrorBoundary>
      <BrowserCompatCheck>
        <DbLoadingGate>
          <Switch>
            <Match when={currentView() === 'projects'}>
              <ProjectList />
            </Match>
            <Match when={currentView() === 'editor'}>
              <AppShell />
            </Match>
          </Switch>
        </DbLoadingGate>
      </BrowserCompatCheck>
    </AppErrorBoundary>
  )
}

export default App
