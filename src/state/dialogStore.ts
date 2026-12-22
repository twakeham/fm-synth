import { create } from 'zustand';

export interface PromptOptions {
  title: string;
  label: string;
  value: string;
  confirmLabel: string;
}

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel: string;
  /** Styles the confirm button as destructive. */
  danger?: boolean;
}

export type Dialog =
  | { kind: 'open-patch' }
  | ({ kind: 'prompt'; resolve: (value: string | null) => void } & PromptOptions)
  | ({ kind: 'confirm'; resolve: (ok: boolean) => void } & ConfirmOptions);

interface DialogState {
  dialog: Dialog | null;
  /** Bumped to ask the toolbar to start renaming the patch. */
  renameRequest: number;
}

/** The one modal dialog shown at a time (open patch, text prompt, confirmation). */
export const useDialogStore = create<DialogState>()(() => ({ dialog: null, renameRequest: 0 }));

const show = (dialog: Dialog) => {
  // A dialog that is replaced counts as cancelled.
  cancelDialog();
  useDialogStore.setState({ dialog });
};

export function cancelDialog(): void {
  const { dialog } = useDialogStore.getState();
  if (dialog?.kind === 'prompt') dialog.resolve(null);
  if (dialog?.kind === 'confirm') dialog.resolve(false);
  useDialogStore.setState({ dialog: null });
}

/** Asks for a line of text; resolves to null when cancelled. */
export function promptText(options: PromptOptions): Promise<string | null> {
  return new Promise((resolve) =>
    show({
      kind: 'prompt',
      ...options,
      resolve: (value) => {
        useDialogStore.setState({ dialog: null });
        resolve(value);
      },
    }),
  );
}

export function confirmAction(options: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) =>
    show({
      kind: 'confirm',
      ...options,
      resolve: (ok) => {
        useDialogStore.setState({ dialog: null });
        resolve(ok);
      },
    }),
  );
}

export function showOpenPatchDialog(): void {
  show({ kind: 'open-patch' });
}

export function requestRename(): void {
  useDialogStore.setState((s) => ({ renameRequest: s.renameRequest + 1 }));
}
