/**
 * A reversible user action. The ONLY way to mutate SQLite + SolidJS store.
 *
 * Rules:
 * - execute() captures "before" state, then: 1. writes SQLite, 2. patches SolidJS store
 * - undo() reverses both operations
 * - Both are idempotent within a session
 */
export interface Command {
  /** Short description for undo/redo UI */
  readonly description: string
  execute(): Promise<void>
  undo(): Promise<void>
}

/**
 * Wraps multiple commands into one undoable operation.
 * All commands execute in order; undo reverses in reverse order.
 */
export class CompoundCommand implements Command {
  public readonly description: string
  private readonly commands: Command[]

  constructor(description: string, commands: Command[]) {
    this.description = description
    this.commands = commands
  }

  async execute(): Promise<void> {
    const executed: Command[] = []
    try {
      for (const cmd of this.commands) {
        await cmd.execute()
        executed.push(cmd)
      }
    } catch (err) {
      // Rollback already-executed commands in reverse order
      for (const cmd of [...executed].reverse()) {
        try { await cmd.undo() } catch { /* best-effort rollback */ }
      }
      throw err
    }
  }

  async undo(): Promise<void> {
    for (const cmd of [...this.commands].reverse()) {
      await cmd.undo()
    }
  }
}
