import { createSignal } from 'solid-js'
import type { Command } from './command'

const MAX_HISTORY = 100

export class CommandHistory {
  private undoStack: Command[] = []
  private redoStack: Command[] = []

  // Reactive signals for UI
  readonly canUndo: () => boolean
  readonly canRedo: () => boolean
  readonly undoDescription: () => string | null
  readonly redoDescription: () => string | null

  private readonly setCanUndo: (v: boolean) => void
  private readonly setCanRedo: (v: boolean) => void
  private readonly setUndoDescription: (v: string | null) => void
  private readonly setRedoDescription: (v: string | null) => void

  constructor() {
    const [canUndo, setCanUndo] = createSignal(false)
    const [canRedo, setCanRedo] = createSignal(false)
    const [undoDescription, setUndoDescription] = createSignal<string | null>(null)
    const [redoDescription, setRedoDescription] = createSignal<string | null>(null)

    this.canUndo = canUndo
    this.canRedo = canRedo
    this.undoDescription = undoDescription
    this.redoDescription = redoDescription

    this.setCanUndo = setCanUndo
    this.setCanRedo = setCanRedo
    this.setUndoDescription = setUndoDescription
    this.setRedoDescription = setRedoDescription
  }

  async execute(command: Command): Promise<void> {
    await command.execute()
    this.undoStack.push(command)
    if (this.undoStack.length > MAX_HISTORY) this.undoStack.shift()
    this.redoStack = []
    this.updateSignals()
  }

  async undo(): Promise<void> {
    const command = this.undoStack[this.undoStack.length - 1]
    if (!command) return
    await command.undo()       // if throws, stack unchanged
    this.undoStack.pop()       // only pop on success
    this.redoStack.push(command)
    this.updateSignals()
  }

  async redo(): Promise<void> {
    const command = this.redoStack[this.redoStack.length - 1]
    if (!command) return
    await command.execute()    // if throws, stack unchanged
    this.redoStack.pop()       // only pop on success
    this.undoStack.push(command)
    this.updateSignals()
  }

  private updateSignals(): void {
    this.setCanUndo(this.undoStack.length > 0)
    this.setCanRedo(this.redoStack.length > 0)
    this.setUndoDescription(this.undoStack.length > 0 ? this.undoStack[this.undoStack.length - 1].description : null)
    this.setRedoDescription(this.redoStack.length > 0 ? this.redoStack[this.redoStack.length - 1].description : null)
  }

  clear(): void {
    this.undoStack = []
    this.redoStack = []
    this.updateSignals()
  }
}

// Singleton
export const commandHistory = new CommandHistory()
