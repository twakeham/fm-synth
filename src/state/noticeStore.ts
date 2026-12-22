import { create } from 'zustand';

export type NoticeKind = 'info' | 'error';

export interface Notice {
  id: number;
  message: string;
  kind: NoticeKind;
}

interface NoticeState {
  notices: Notice[];
  dismiss: (id: number) => void;
}

let nextId = 1;

/** Short-lived messages in the corner of the window (Obsidian's "Notice"). */
export const useNoticeStore = create<NoticeState>()((set) => ({
  notices: [],
  dismiss: (id) => set((s) => ({ notices: s.notices.filter((n) => n.id !== id) })),
}));

/** Shows a notice; errors stay up longer. Returns its id. */
export function notify(message: string, kind: NoticeKind = 'info'): number {
  const id = nextId++;
  useNoticeStore.setState((s) => ({ notices: [...s.notices, { id, message, kind }] }));
  setTimeout(() => useNoticeStore.getState().dismiss(id), kind === 'error' ? 8000 : 3000);
  return id;
}
