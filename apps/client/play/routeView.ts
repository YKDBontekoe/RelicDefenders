import { signal } from '@preact/signals';

/** Expedition screen on display: the route map, or the person waiting at the current stop. */
export const routeView = signal<'map' | 'roadside' | undefined>(undefined);
