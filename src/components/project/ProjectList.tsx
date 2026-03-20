import { For, Show, createResource, createSignal } from 'solid-js'
import type { Component } from 'solid-js'
import { commandHistory } from '../../commands/command-history'
import { CreateProjectCommand, DeleteProjectCommand } from '../../commands/project-commands'
import { loadProject } from '../../stores/project-store'
import { setCurrentView, setCurrentProjectId } from '../../stores/ui-store'
import { listProjects } from '../../db/queries/project-queries'

function formatDate(ts: number): string {
  return new Date(ts).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

export const ProjectList: Component = () => {
  const [projects, { refetch }] = createResource(() => listProjects())
  const [isCreatingForm, setIsCreatingForm] = createSignal(false)
  const [isCreating, setIsCreating] = createSignal(false)
  const [deletingId, setDeletingId] = createSignal<string | null>(null)
  const [newProjectName, setNewProjectName] = createSignal('')
  const [error, setError] = createSignal<string | null>(null)

  const showError = (msg: string) => {
    setError(msg)
    setTimeout(() => setError(null), 5000)
  }

  const handleOpenProject = async (projectId: string) => {
    setError(null)
    try {
      await loadProject(projectId)
      setCurrentProjectId(projectId)
      setCurrentView('editor')
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to open project')
    }
  }

  const handleCreateProject = async () => {
    const name = newProjectName().trim()
    if (!name || isCreating()) return
    setError(null)
    setIsCreating(true)
    try {
      await commandHistory.execute(new CreateProjectCommand(name))
      // CreateProjectCommand navigates to editor — no need to refetch
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to create project')
    } finally {
      setIsCreating(false)
    }
  }

  const handleDeleteProject = async (projectId: string, projectName: string) => {
    if (!confirm(`Delete project "${projectName}"? This cannot be undone.`)) return
    if (deletingId()) return
    setError(null)
    setDeletingId(projectId)
    try {
      await commandHistory.execute(new DeleteProjectCommand(projectId))
      void refetch()
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to delete project')
    } finally {
      setDeletingId(null)
    }
  }

  const handleNewProjectKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter') void handleCreateProject()
    if (e.key === 'Escape') {
      setIsCreatingForm(false)
      setNewProjectName('')
    }
  }

  return (
    <div class="min-h-screen bg-gray-900 text-white flex flex-col items-center justify-start pt-16 px-4">
      <div class="w-full max-w-2xl">
        {/* Header */}
        <div class="flex items-center justify-between mb-8">
          <h1 class="text-2xl font-semibold">BrowserCut</h1>
          <button
            class="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-sm rounded font-medium"
            onClick={() => {
              setIsCreatingForm(true)
              setNewProjectName('')
            }}
          >
            New Project
          </button>
        </div>

        {/* Error message */}
        <Show when={error()}>
          <div class="mb-4 px-4 py-3 bg-red-900/50 border border-red-700 rounded text-red-300 text-sm">
            {error()}
          </div>
        </Show>

        {/* New project input */}
        <Show when={isCreatingForm()}>
          <div class="mb-4 flex gap-2">
            <input
              class="flex-1 px-3 py-2 bg-gray-800 border border-gray-600 focus:border-blue-500 rounded text-sm outline-none text-white placeholder-gray-500"
              placeholder="Project name"
              value={newProjectName()}
              onInput={(e) => setNewProjectName(e.currentTarget.value)}
              onKeyDown={handleNewProjectKeyDown}
              autofocus
            />
            <button
              class="px-3 py-2 bg-blue-600 hover:bg-blue-500 text-sm rounded disabled:opacity-50 disabled:cursor-not-allowed"
              onClick={() => void handleCreateProject()}
              disabled={!newProjectName().trim() || isCreating()}
            >
              {isCreating() ? 'Creating...' : 'Create'}
            </button>
            <button
              class="px-3 py-2 bg-gray-700 hover:bg-gray-600 text-sm rounded"
              onClick={() => {
                setIsCreatingForm(false)
                setNewProjectName('')
              }}
            >
              Cancel
            </button>
          </div>
        </Show>

        {/* Projects list */}
        <Show
          when={!projects.loading}
          fallback={
            <div class="text-center text-gray-500 py-12 text-sm">Loading projects...</div>
          }
        >
          <Show
            when={(projects() ?? []).length > 0}
            fallback={
              <div class="text-center text-gray-600 py-12">
                <p class="text-lg mb-2">No projects yet</p>
                <p class="text-sm">Create a new project to get started.</p>
              </div>
            }
          >
            <div class="flex flex-col gap-2">
              <For each={projects()}>
                {(project) => (
                  <div
                    class="flex items-center gap-4 px-4 py-3 bg-gray-800 hover:bg-gray-750 border border-gray-700 rounded-lg cursor-pointer group transition-colors"
                    onClick={() => void handleOpenProject(project.id)}
                  >
                    {/* Project info */}
                    <div class="flex-1 min-w-0">
                      <p class="text-sm font-medium text-white">{project.name}</p>
                      <p class="text-xs text-gray-500 mt-0.5">
                        {project.resolution_w}×{project.resolution_h} · {formatDate(project.created_at)}
                      </p>
                    </div>

                    {/* Delete button */}
                    <button
                      class="opacity-0 group-hover:opacity-100 px-2 py-1 text-xs text-gray-500 hover:text-red-400 hover:bg-red-900/20 rounded transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                      title="Delete project"
                      disabled={deletingId() === project.id}
                      onClick={(e) => {
                        e.stopPropagation()
                        void handleDeleteProject(project.id, project.name)
                      }}
                    >
                      {deletingId() === project.id ? 'Deleting...' : 'Delete'}
                    </button>
                  </div>
                )}
              </For>
            </div>
          </Show>
        </Show>
      </div>
    </div>
  )
}
