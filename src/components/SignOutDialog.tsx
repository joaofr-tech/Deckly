import { useState } from 'react';
import Button from './Button';
import Dialog from './Dialog';

interface SignOutDialogProps {
  /** Words with changes that the account does not have yet. */
  waiting: number;
  /** They are going up now. */
  sending: boolean;
  onSignOut: () => Promise<void>;
  onClose: () => void;
}

export default function SignOutDialog({ waiting, sending, onSignOut, onClose }: SignOutDialogProps) {
  const [leaving, setLeaving] = useState(false);

  const handleSignOut = async () => {
    setLeaving(true);
    await onSignOut();
    onClose();
  };

  return (
    <Dialog title="Sign out?" onClose={onClose}>
      <p className="mt-1.5 text-sm text-secondary leading-relaxed">
        {waiting === 0
          ? 'Your words stay saved in your account.'
          : sending
            ? 'Saving your last changes...'
            : `${waiting === 1 ? '1 word has' : `${waiting} words have`} changes that did not go up yet. They stay on this device, hidden, and go up when you sign in here again.`}
      </p>
      <div className="mt-6 grid grid-cols-2 gap-3">
        <Button autoFocus className="h-11" onClick={onClose}>Cancel</Button>
        <Button look="danger" className="h-11" disabled={leaving || (waiting > 0 && sending)} onClick={handleSignOut}>
          {leaving ? 'Signing out...' : 'Sign out'}
        </Button>
      </div>
    </Dialog>
  );
}
