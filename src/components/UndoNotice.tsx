import { useEffect, type ReactNode } from 'react';

interface UndoNoticeProps {
  /** What was done. A new one starts the time again. */
  startedBy: unknown;
  onUndo: () => void;
  onEnd: () => void;
  children: ReactNode;
}

const NOTICE_MS = 5000;

/** Says what was just done and, for a few seconds, takes it back. */
export default function UndoNotice({ startedBy, onUndo, onEnd, children }: UndoNoticeProps) {
  useEffect(() => {
    const timer = setTimeout(onEnd, NOTICE_MS);
    return () => clearTimeout(timer);
  }, [startedBy]);

  return (
    <div role="status" className="max-w-full flex items-center gap-3 pl-3.5 pr-1.5 py-1 rounded-lg bg-surface border border-line text-xs text-secondary">
      <span className="min-w-0 truncate">{children}</span>
      <button type="button" onClick={onUndo} className="shrink-0 px-2 py-1 rounded-md font-medium text-accent hover:bg-accent/10 transition-colors">
        Undo
      </button>
    </div>
  );
}
