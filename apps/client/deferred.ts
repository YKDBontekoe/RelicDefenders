import { signal } from '@preact/signals';
import { retryable } from './retryable';

export const screens = signal<typeof import('./screens')>();
export const loadScreens = retryable(async () => {
  screens.value = await import('./screens');
});
