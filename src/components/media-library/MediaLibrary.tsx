import { For, Show, createSignal } from 'solid-js'
import type { Component } from 'solid-js'
import { projectStore } from '../../stores/project-store'
import { commandHistory } from '../../commands/command-history'
import { ImportMediaCommand } from '../../commands/media-commands'
import { DeleteMediaCommand } from '../../commands/media-commands'
import { currentProjectId } from '../../stores/ui-store'
import { ImportDropzone } from './ImportDropzone'
import type { MediaFile } from '../../db/types'

function formatDuration(durationUs: number | null): string {
  if (durationUs === null) return '--'
  const totalSecs = Math.floor(durationUs / 1_000_000)
  const hours = Math.floor(totalSecs / 3600)
  const mins = Math.floor((totalSecs % 3600) / 60)
  const secs = totalSecs % 60
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  }
  return `${mins}:${String(secs).padStart(2, '0')}`
}

function formatResolution(file: MediaFile): string {
  if (file.width && file.height) return `${file.width}x${file.height}`
  return ''
}

export const MediaLibrary: Component = () => {
  const [isImporting, setIsImporting] = createSignal(false)

  const handleFiles = async (files: FileList) => {
    const projectId = currentProjectId()
    if (!projectId || isImporting()) return
    setIsImporting(true)
    try {
      for (const file of Array.from(files)) {
        await commandHistory.execute(new ImportMediaCommand(file, projectId))
      }
    } finally {
      setIsImporting(false)
    }
  }

  const handleDelete = (mediaFileId: string) => {
    void commandHistory.execute(new DeleteMediaCommand(mediaFileId))
  }

  return (
    <div class="flex flex-col h-full">
      {/* Header */}
      <div class="px-3 py-2 border-b border-gray-700 flex items-center">
        <span class="text-xs font-semibold text-gray-400 uppercase tracking-wider flex-1">
          Media Library
        </span>
        <Show when={isImporting()}>
          <span class="text-xs text-blue-400">Importing...</span>
        </Show>
      </div>

      {/* File list */}
      <div class="flex-1 overflow-y-auto">
        <For
          each={projectStore.mediaFiles}
          fallback={
            <div class="p-3 text-gray-600 text-xs text-center">No media files</div>
          }
        >
          {(file) => (
            <div class="flex items-start gap-2 px-3 py-2 hover:bg-gray-700/50 group border-b border-gray-700/50">
              <div class="flex-1 min-w-0">
                <p class="text-xs text-gray-200 truncate" title={file.filename}>
                  {file.filename}
                </p>
                <p class="text-xs text-gray-500 mt-0.5">
                  {formatDuration(file.duration_us)}
                  {formatResolution(file) ? ` · ${formatResolution(file)}` : ''}
                </p>
              </div>
              <button
                class="opacity-0 group-hover:opacity-100 text-gray-500 hover:text-red-400 text-xs px-1 shrink-0 transition-opacity"
                title="Remove from project"
                onClick={() => handleDelete(file.id)}
              >
                ✕
              </button>
            </div>
          )}
        </For>
      </div>

      {/* Import dropzone */}
      <div class="p-3 border-t border-gray-700">
        <ImportDropzone
          onFiles={(files) => void handleFiles(files)}
          accept="video/*,audio/*"
          disabled={isImporting()}
        />
      </div>
    </div>
  )
}
