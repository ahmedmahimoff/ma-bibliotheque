import { useEffect } from 'react';
import { AlertTriangle, Check } from 'lucide-react';

export interface ToastState {
  id: number;
  text: string;
  kind: 'success' | 'error';
}

export default function Toast({ toast, onDone }: { toast: ToastState; onDone: () => void }) {
  useEffect(() => {
    const t = window.setTimeout(onDone, toast.kind === 'error' ? 6000 : 3000);
    return () => window.clearTimeout(t);
  }, [toast.id, toast.kind, onDone]);

  const isError = toast.kind === 'error';
  return (
    <div
      role="status"
      className={`fixed bottom-4 left-1/2 z-[60] flex max-w-[92vw] -translate-x-1/2 items-center gap-2 rounded-lg border px-4 py-2.5 text-sm shadow-xl ${
        isError ? 'border-danger/50 bg-card text-danger' : 'border-accent/40 bg-card text-white'
      }`}
    >
      {isError ? <AlertTriangle size={16} /> : <Check size={16} className="text-accent" />}
      <span>{toast.text}</span>
    </div>
  );
}
