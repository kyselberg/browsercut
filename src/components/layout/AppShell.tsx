import type { Component } from 'solid-js'
import { Show } from 'solid-js'
import { showInspector, showMediaLibrary } from '../../stores/ui-store'
import { projectStore } from '../../stores/project-store'
import { MediaLibrary } from '../media-library/MediaLibrary'

export const AppShell: Component = () => {
  return (
    <div class="h-screen bg-gray-900 text-white flex flex-col overflow-hidden">
      {/* Top bar */}
      <header class="h-12 bg-gray-800 border-b border-gray-700 flex items-center px-4 gap-4 flex-shrink-0">
        <span class="font-semibold text-sm">BrowserCut</span>
        <span class="text-gray-500 text-sm">|</span>
        <span class="text-gray-400 text-sm">{projectStore.project?.name ?? ''}</span>
        <div class="flex-1" />
        <button class="px-3 py-1 bg-blue-600 hover:bg-blue-500 text-sm rounded">Export</button>
      </header>

      {/* Main area */}
      <div class="flex-1 flex overflow-hidden">
        {/* Media library panel */}
        <Show when={showMediaLibrary()}>
          <aside class="w-64 bg-gray-800 border-r border-gray-700 flex-shrink-0 flex flex-col">
            <MediaLibrary />
          </aside>
        </Show>

        {/* Center: Preview + Timeline */}
        <main class="flex-1 flex flex-col overflow-hidden">
          {/* Preview */}
          <div class="flex-1 bg-black flex items-center justify-center">
            <p class="text-gray-600 text-sm">Preview</p>
          </div>
          {/* Timeline */}
          <div class="h-48 bg-gray-800 border-t border-gray-700">
            <p class="p-4 text-gray-600 text-sm">Timeline</p>
          </div>
        </main>

        {/* Inspector panel */}
        <Show when={showInspector()}>
          <aside class="w-64 bg-gray-800 border-l border-gray-700 flex-shrink-0">
            <div class="p-4 text-gray-400 text-sm">Inspector</div>
          </aside>
        </Show>
      </div>
    </div>
  )
}
