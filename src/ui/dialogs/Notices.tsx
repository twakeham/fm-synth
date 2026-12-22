import { X } from 'lucide-react';
import { useNoticeStore } from '@/state/noticeStore';
import './dialogs.css';

/** Obsidian-style notices in the top-right corner. */
export function Notices() {
  const notices = useNoticeStore((s) => s.notices);
  const dismiss = useNoticeStore((s) => s.dismiss);
  return (
    <div className="notice-container" aria-live="polite">
      {notices.map((notice) => (
        <div
          key={notice.id}
          className={`notice${notice.kind === 'error' ? ' is-error' : ''}`}
          role={notice.kind === 'error' ? 'alert' : 'status'}
          data-testid="notice"
        >
          <span>{notice.message}</span>
          <button
            type="button"
            className="clickable-icon notice-close"
            aria-label="Dismiss"
            onClick={() => dismiss(notice.id)}
          >
            <X size={12} aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}
