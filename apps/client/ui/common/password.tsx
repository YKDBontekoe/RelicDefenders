import { Eye, EyeOff } from 'lucide-preact';
import { useState } from 'preact/hooks';
import { IconButton } from '../common';

export function PasswordField({
  label,
  value,
  change,
  newPassword = false,
}: {
  label: string;
  value: string;
  change: (value: string) => void;
  newPassword?: boolean;
}) {
  const [visible, show] = useState(false);
  return (
    <div class="passwordField">
      <input
        aria-label={label}
        name={label.toLowerCase().replaceAll(' ', '-')}
        {...(visible ? { type: 'text' as const } : { type: 'password' as const })}
        autoComplete={newPassword ? 'new-password' : 'current-password'}
        autoCapitalize="none"
        autoCorrect="off"
        spellcheck={false}
        required
        minLength={newPassword ? 10 : undefined}
        maxLength={128}
        placeholder={label}
        value={value}
        onInput={(e) => change(e.currentTarget.value)}
      />
      <IconButton title={(visible ? 'Hide ' : 'Show ') + label.toLowerCase()} onClick={() => show(!visible)}>
        {visible ? <EyeOff /> : <Eye />}
      </IconButton>
    </div>
  );
}
