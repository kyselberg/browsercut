import { ErrorBoundary as SolidErrorBoundary } from 'solid-js'
import type { Component, JSX } from 'solid-js'

interface Props {
  children: JSX.Element
  /** Optional custom fallback. Receives the error and a reset function. */
  fallback?: (err: Error, reset: () => void) => JSX.Element
}

export const AppErrorBoundary: Component<Props> = (props) => {
  return (
    <SolidErrorBoundary
      fallback={(err, reset) => {
        if (props.fallback) return props.fallback(err, reset)
        return (
          <div class="flex flex-col items-center justify-center min-h-32 p-6 bg-red-950 border border-red-800 rounded-lg text-center">
            <p class="text-red-300 font-semibold mb-2">Something went wrong</p>
            <p class="text-red-400 text-sm mb-4 font-mono">{err.message}</p>
            <button
              class="px-4 py-2 bg-red-800 hover:bg-red-700 text-white rounded text-sm"
              onClick={reset}
            >
              Try again
            </button>
          </div>
        )
      }}
    >
      {props.children}
    </SolidErrorBoundary>
  )
}
