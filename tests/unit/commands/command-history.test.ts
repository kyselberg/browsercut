import { describe, it, expect, vi, beforeEach } from 'vitest'
import { CommandHistory } from '../../../src/commands/command-history'
import { CompoundCommand } from '../../../src/commands/command'
import type { Command } from '../../../src/commands/command'

function makeCommand(description: string, onExecute?: () => void, onUndo?: () => void): Command {
  return {
    description,
    execute: vi.fn(async () => { onExecute?.() }),
    undo: vi.fn(async () => { onUndo?.() }),
  }
}

describe('CommandHistory', () => {
  let history: CommandHistory

  beforeEach(() => {
    history = new CommandHistory()
  })

  it('starts with canUndo=false and canRedo=false', () => {
    expect(history.canUndo()).toBe(false)
    expect(history.canRedo()).toBe(false)
  })

  it('starts with null descriptions', () => {
    expect(history.undoDescription()).toBeNull()
    expect(history.redoDescription()).toBeNull()
  })

  it('execute adds to undo stack and updates canUndo', async () => {
    const cmd = makeCommand('action')
    await history.execute(cmd)
    expect(history.canUndo()).toBe(true)
    expect(history.canRedo()).toBe(false)
  })

  it('execute calls command.execute', async () => {
    const cmd = makeCommand('action')
    await history.execute(cmd)
    expect(cmd.execute).toHaveBeenCalledOnce()
  })

  it('execute clears the redo stack', async () => {
    const cmd1 = makeCommand('first')
    const cmd2 = makeCommand('second')
    await history.execute(cmd1)
    await history.undo()
    expect(history.canRedo()).toBe(true)
    await history.execute(cmd2)
    expect(history.canRedo()).toBe(false)
  })

  it('undoDescription reflects top of undo stack', async () => {
    const cmd1 = makeCommand('first')
    const cmd2 = makeCommand('second')
    await history.execute(cmd1)
    await history.execute(cmd2)
    expect(history.undoDescription()).toBe('second')
  })

  it('undo pops from undo stack and pushes to redo', async () => {
    const cmd = makeCommand('action')
    await history.execute(cmd)
    await history.undo()
    expect(history.canUndo()).toBe(false)
    expect(history.canRedo()).toBe(true)
    expect(cmd.undo).toHaveBeenCalledOnce()
  })

  it('undo does nothing when stack is empty', async () => {
    // Should not throw
    await history.undo()
    expect(history.canUndo()).toBe(false)
  })

  it('redo re-executes the command', async () => {
    const cmd = makeCommand('action')
    await history.execute(cmd)
    await history.undo()
    await history.redo()
    expect(cmd.execute).toHaveBeenCalledTimes(2)
    expect(history.canUndo()).toBe(true)
    expect(history.canRedo()).toBe(false)
  })

  it('redo does nothing when stack is empty', async () => {
    await history.redo()
    expect(history.canRedo()).toBe(false)
  })

  it('redoDescription reflects top of redo stack', async () => {
    const cmd = makeCommand('my action')
    await history.execute(cmd)
    await history.undo()
    expect(history.redoDescription()).toBe('my action')
  })

  it('undoDescription is null after undo empties stack', async () => {
    const cmd = makeCommand('action')
    await history.execute(cmd)
    await history.undo()
    expect(history.undoDescription()).toBeNull()
  })

  it('redoDescription is null after redo empties stack', async () => {
    const cmd = makeCommand('action')
    await history.execute(cmd)
    await history.undo()
    await history.redo()
    expect(history.redoDescription()).toBeNull()
  })

  it('clear empties both stacks', async () => {
    const cmd = makeCommand('action')
    await history.execute(cmd)
    await history.undo()
    history.clear()
    expect(history.canUndo()).toBe(false)
    expect(history.canRedo()).toBe(false)
    expect(history.undoDescription()).toBeNull()
    expect(history.redoDescription()).toBeNull()
  })

  it('undo leaves stack unchanged if command.undo throws', async () => {
    const cmd = makeCommand('action')
    vi.mocked(cmd.undo).mockRejectedValueOnce(new Error('undo failed'))
    await history.execute(cmd)
    await expect(history.undo()).rejects.toThrow('undo failed')
    // Stack should be unchanged: still can undo, cannot redo
    expect(history.canUndo()).toBe(true)
    expect(history.canRedo()).toBe(false)
  })

  it('redo leaves stack unchanged if command.execute throws', async () => {
    const cmd = makeCommand('action')
    await history.execute(cmd)
    await history.undo()
    vi.mocked(cmd.execute).mockRejectedValueOnce(new Error('redo failed'))
    await expect(history.redo()).rejects.toThrow('redo failed')
    // Stack should be unchanged: can redo, cannot undo
    expect(history.canRedo()).toBe(true)
    expect(history.canUndo()).toBe(false)
  })

  it('caps undo stack at MAX_HISTORY (100)', async () => {
    for (let i = 0; i < 105; i++) {
      await history.execute(makeCommand(`cmd-${i}`))
    }
    // After 105 executes, only 100 remain
    // We can undo 100 times but not 101
    let undoCount = 0
    while (history.canUndo()) {
      await history.undo()
      undoCount++
      if (undoCount > 105) break // safety
    }
    expect(undoCount).toBe(100)
  })
})

describe('CompoundCommand', () => {
  it('executes all commands in order', async () => {
    const order: string[] = []
    const cmd1 = makeCommand('first', () => order.push('first'))
    const cmd2 = makeCommand('second', () => order.push('second'))
    const cmd3 = makeCommand('third', () => order.push('third'))

    const compound = new CompoundCommand('compound', [cmd1, cmd2, cmd3])
    await compound.execute()

    expect(order).toEqual(['first', 'second', 'third'])
  })

  it('undoes in reverse order', async () => {
    const order: string[] = []
    const cmd1 = makeCommand('first', undefined, () => order.push('first'))
    const cmd2 = makeCommand('second', undefined, () => order.push('second'))
    const cmd3 = makeCommand('third', undefined, () => order.push('third'))

    const compound = new CompoundCommand('compound', [cmd1, cmd2, cmd3])
    await compound.undo()

    expect(order).toEqual(['third', 'second', 'first'])
  })

  it('has the correct description', () => {
    const compound = new CompoundCommand('do many things', [])
    expect(compound.description).toBe('do many things')
  })

  it('can be used with CommandHistory', async () => {
    const history = new CommandHistory()
    const order: string[] = []
    const cmd1 = makeCommand('a', () => order.push('exec-a'), () => order.push('undo-a'))
    const cmd2 = makeCommand('b', () => order.push('exec-b'), () => order.push('undo-b'))

    const compound = new CompoundCommand('compound', [cmd1, cmd2])
    await history.execute(compound)
    expect(order).toEqual(['exec-a', 'exec-b'])

    await history.undo()
    expect(order).toEqual(['exec-a', 'exec-b', 'undo-b', 'undo-a'])
  })

  it('rolls back already-executed commands when one fails', async () => {
    const order: string[] = []
    const cmd1 = makeCommand('a', () => order.push('exec-a'), () => order.push('undo-a'))
    const cmd2: Command = {
      description: 'failing',
      execute: vi.fn(async () => { throw new Error('cmd2 failed') }),
      undo: vi.fn(async () => { order.push('undo-failing') }),
    }
    const cmd3 = makeCommand('c', () => order.push('exec-c'), () => order.push('undo-c'))

    const compound = new CompoundCommand('compound', [cmd1, cmd2, cmd3])
    await expect(compound.execute()).rejects.toThrow('cmd2 failed')

    // cmd1 should have been rolled back; cmd3 was never executed
    expect(order).toEqual(['exec-a', 'undo-a'])
  })
})
