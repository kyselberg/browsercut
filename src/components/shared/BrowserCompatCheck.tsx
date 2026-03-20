import { createResource, Show } from 'solid-js'
import type { Component, JSX } from 'solid-js'
import { checkBrowserCompatibility } from '../../lib/browser-compat'

interface Props {
  children: JSX.Element
}

export const BrowserCompatCheck: Component<Props> = (props) => {
  const [compat] = createResource(checkBrowserCompatibility)

  return (
    <Show
      when={compat() && compat()!.supported}
      fallback={
        <Show
          when={compat()}
          fallback={
            <div class="flex items-center justify-center min-h-screen bg-gray-900 text-gray-400">
              Checking browser compatibility...
            </div>
          }
        >
          {/* Unsupported browser message */}
          <div class="flex flex-col items-center justify-center min-h-screen bg-gray-900 text-white p-8">
            <h1 class="text-2xl font-bold mb-4">Browser Not Supported</h1>
            <p class="text-gray-400 mb-4">BrowserCut requires the following browser APIs:</p>
            <ul class="text-red-400 text-sm list-disc list-inside mb-6">
              {compat()?.missing.map(m => <li>{m}</li>)}
            </ul>
            {compat()?.warnings.length ? (
              <p class="text-yellow-400 text-sm">Warnings: {compat()?.warnings.join(', ')}</p>
            ) : null}
            <p class="text-gray-500 text-sm mt-4">Please use Chrome 94+ or Edge 94+</p>
          </div>
        </Show>
      }
    >
      {props.children}
    </Show>
  )
}
