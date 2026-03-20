import { createSignal } from 'solid-js'
import { createStore } from 'solid-js/store'

// Navigation
export type AppView = 'projects' | 'editor'
export const [currentView, setCurrentView] = createSignal<AppView>('projects')
export const [currentProjectId, setCurrentProjectId] = createSignal<string | null>(null)

// Panel visibility
export const [showInspector, setShowInspector] = createSignal(true)
export const [showMediaLibrary, setShowMediaLibrary] = createSignal(true)

// Selection state
export interface SelectionState {
  selectedClipIds: string[]
  selectedTrackId: string | null
}
export const [selection, setSelection] = createStore<SelectionState>({
  selectedClipIds: [],
  selectedTrackId: null,
})

export function selectClip(clipId: string, multiSelect = false): void {
  if (multiSelect) {
    setSelection('selectedClipIds', ids => [...ids, clipId])
  } else {
    setSelection({ selectedClipIds: [clipId], selectedTrackId: null })
  }
}

export function deselectAll(): void {
  setSelection({ selectedClipIds: [], selectedTrackId: null })
}

export function selectTrack(trackId: string | null): void {
  setSelection({ selectedTrackId: trackId, selectedClipIds: [] })
}

// Loading state
export const [isDbInitializing, setIsDbInitializing] = createSignal(true)
export const [dbInitError, setDbInitError] = createSignal<string | null>(null)
export const [isDbLockedByOtherTab, setIsDbLockedByOtherTab] = createSignal(false)
