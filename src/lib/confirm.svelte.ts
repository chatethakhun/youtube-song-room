/** Replacement for window.confirm(): `await askConfirm({...})` opens the ConfirmModal in App.svelte. */
export interface ConfirmOptions {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** red confirm button, for destructive actions */
  danger?: boolean;
}

interface Pending extends Required<Omit<ConfirmOptions, 'message'>> {
  message: string;
  resolve: (ok: boolean) => void;
}

let pending = $state<Pending | null>(null);

export const confirmState = {
  get current() {
    return pending;
  },
};

export function askConfirm(options: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    pending?.resolve(false); // a newer question replaces an unanswered one
    pending = {
      message: '',
      confirmLabel: 'ตกลง',
      cancelLabel: 'ยกเลิก',
      danger: false,
      ...options,
      resolve,
    };
  });
}

/** Called by the modal: true = confirmed, false = cancelled / dismissed. */
export function answerConfirm(ok: boolean) {
  const p = pending;
  pending = null;
  p?.resolve(ok);
}
