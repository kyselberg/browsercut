import { Show } from 'solid-js'
import type { Component, JSX } from 'solid-js'
import { isDbInitializing, dbInitError, isDbLockedByOtherTab } from '../../stores/ui-store'
import { LoadingSpinner } from './LoadingSpinner'

interface Props {
  children: JSX.Element
}

export const DbLoadingGate: Component<Props> = (props) => {
  return (
    <Show
      when={!isDbInitializing()}
      fallback={
        <div class="flex items-center justify-center min-h-screen bg-gray-900">
          <Show
            when={isDbLockedByOtherTab()}
            fallback={
              <Show
                when={dbInitError()}
                fallback={
                  <LoadingSpinner message="Initializing database..." size="lg" />
                }
              >
                <div class="text-center">
                  <p class="text-red-400 font-semibold mb-2">Database error</p>
                  <p class="text-red-500 text-sm font-mono">{dbInitError()}</p>
                  <button
                    onClick={() => window.location.reload()}
                    class="mt-4 px-4 py-2 bg-red-800 hover:bg-red-700 text-white rounded text-sm"
                  >
                    Reload
                  </button>
                </div>
              </Show>
            }
          >
            {/* Other tab has the DB locked */}
            <div class="text-center text-yellow-400">
              <p class="font-semibold mb-2">BrowserCut is already open in another tab</p>
              <p class="text-sm">Please close the other tab and reload this page.</p>
              <button
                onClick={() => window.location.reload()}
                class="mt-4 px-4 py-2 bg-yellow-800 hover:bg-yellow-700 text-white rounded text-sm"
              >
                Reload
              </button>
            </div>
          </Show>
        </div>
      }
    >
      {props.children}
    </Show>
  )
}
