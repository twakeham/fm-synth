import { useEffect } from 'react';
import { registerCoreCommands } from '@/app/coreCommands';
import { CommandPalette } from '@/ui/commands/CommandPalette';
import { useGlobalHotkeys } from '@/ui/commands/useGlobalHotkeys';
import { AppShell } from '@/ui/layout/AppShell';

export function App() {
  useEffect(() => registerCoreCommands(), []);
  useGlobalHotkeys();

  return (
    <>
      <AppShell />
      <CommandPalette />
    </>
  );
}
