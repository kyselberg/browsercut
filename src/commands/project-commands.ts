import { generateId } from '../lib/id'
import {
  createProject as dbCreateProject,
  updateProject as dbUpdateProject,
  deleteProject as dbDeleteProject,
} from '../db/queries/project-queries'
import { deleteDirectory } from '../storage/opfs'
import { clearProject, patchProject, projectStore } from '../stores/project-store'
import { setCurrentProjectId, setCurrentView } from '../stores/ui-store'
import type { Command } from './command'
import type { Project } from '../db/types'

/**
 * Create a new project and navigate to the editor.
 */
export class CreateProjectCommand implements Command {
  readonly description = 'Create project'
  private projectId: string

  private readonly name: string

  constructor(name: string) {
    this.name = name
    this.projectId = generateId()
  }

  async execute(): Promise<void> {
    const project = await dbCreateProject({
      id: this.projectId,
      name: this.name,
      resolution_w: 1920,
      resolution_h: 1080,
      fps_num: 30,
      fps_den: 1,
      sample_rate: 48000,
      bg_color: '#000000',
    })
    clearProject()
    patchProject(project)
    setCurrentProjectId(this.projectId)
    setCurrentView('editor')
  }

  async undo(): Promise<void> {
    await dbDeleteProject(this.projectId)
    clearProject()
    setCurrentProjectId(null)
    setCurrentView('projects')
  }
}

/**
 * Update project settings.
 */
export class UpdateProjectSettingsCommand implements Command {
  readonly description = 'Update project settings'
  private previousValues: Partial<Project> = {}

  private readonly projectId: string
  private readonly updates: Partial<Omit<Project, 'id' | 'created_at' | 'updated_at'>>

  constructor(projectId: string, updates: Partial<Omit<Project, 'id' | 'created_at' | 'updated_at'>>) {
    this.projectId = projectId
    this.updates = updates
  }

  async execute(): Promise<void> {
    // Capture before state
    const current = projectStore.project
    if (current) {
      this.previousValues = Object.fromEntries(
        Object.keys(this.updates).map(k => [k, current[k as keyof Project]]),
      ) as Partial<Project>
    }
    await dbUpdateProject(this.projectId, this.updates)
    patchProject(this.updates)
  }

  async undo(): Promise<void> {
    if (Object.keys(this.previousValues).length === 0) return // execute() was never called
    await dbUpdateProject(this.projectId, this.previousValues as Partial<Omit<Project, 'id' | 'created_at' | 'updated_at'>>)
    patchProject(this.previousValues)
  }
}

/**
 * Delete a project and all its data.
 *
 * Undo is NOT supported (too complex — would need to restore all OPFS files).
 * Calling undo() throws an error.
 */
export class DeleteProjectCommand implements Command {
  readonly description = 'Delete project'

  private readonly projectId: string

  constructor(projectId: string) {
    this.projectId = projectId
  }

  async execute(): Promise<void> {
    // 1. Delete from SQLite (CASCADE deletes tracks, clips, media_files)
    await dbDeleteProject(this.projectId)

    // 2. Delete all OPFS files for this project
    await deleteDirectory(`projects/${this.projectId}`)

    // 3. Clear store and navigate back
    clearProject()
    setCurrentProjectId(null)
    setCurrentView('projects')
  }

  async undo(): Promise<void> {
    throw new Error('DeleteProjectCommand: undo is not supported')
  }
}
