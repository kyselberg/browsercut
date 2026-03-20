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
  constructor(
    public readonly description: string,
    private readonly commands: Command[],
  ) {}

  async execute(): Promise<void> {
    for (const cmd of this.commands) {
      await cmd.execute()
    }
  }

  async undo(): Promise<void> {
    for (const cmd of [...this.commands].reverse()) {
      await cmd.undo()
    }
  }
}
