import type { LucideIcon } from 'lucide-react';
import { matchesHotkey, type Hotkey, type KeyboardEventLike } from './hotkeys';

export interface Command {
  id: string;
  name: string;
  icon?: LucideIcon;
  hotkey?: Hotkey;
  /** When false the command is hidden from the palette and hotkeys are ignored. */
  isEnabled?: () => boolean;
  run: () => void;
}

type Listener = () => void;

export class CommandRegistry {
  private readonly commands = new Map<string, Command>();
  private readonly listeners = new Set<Listener>();
  private snapshot: Command[] = [];

  register(command: Command): () => void {
    if (this.commands.has(command.id)) {
      throw new Error(`Command "${command.id}" is already registered`);
    }
    this.commands.set(command.id, command);
    this.changed();
    return () => this.unregister(command.id);
  }

  unregister(id: string): void {
    if (this.commands.delete(id)) this.changed();
  }

  get(id: string): Command | undefined {
    return this.commands.get(id);
  }

  /** Stable snapshot (same reference until the registry changes). */
  list(): Command[] {
    return this.snapshot;
  }

  listEnabled(): Command[] {
    return this.snapshot.filter((c) => c.isEnabled?.() ?? true);
  }

  run(id: string): boolean {
    const command = this.commands.get(id);
    if (!command || !(command.isEnabled?.() ?? true)) return false;
    command.run();
    return true;
  }

  findByHotkey(event: KeyboardEventLike, isMac?: boolean): Command | undefined {
    return this.listEnabled().find((c) => c.hotkey && matchesHotkey(event, c.hotkey, isMac));
  }

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  clear(): void {
    this.commands.clear();
    this.changed();
  }

  private changed(): void {
    this.snapshot = [...this.commands.values()].sort((a, b) => a.name.localeCompare(b.name));
    for (const listener of this.listeners) listener();
  }
}

export const commandRegistry = new CommandRegistry();

export function registerCommand(command: Command): () => void {
  return commandRegistry.register(command);
}
