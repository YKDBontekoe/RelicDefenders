/** Deliberately coarse browser families. User agents and device identifiers never leave the browser. */
export const browsers = ['Chromium', 'Safari', 'Firefox', 'Edge', 'Other'] as const;
/** Effects and multi-sampling are independent settings. Scale stays numeric in diagnostics. */
export const qualities = ['low', 'low_msaa', 'standard', 'standard_msaa'] as const;
/** Closed categories only. Messages, URLs, source code and promise rejection values are excluded. */
export const faults = ['javascript', 'rejection', 'screen', 'render', 'gpu'] as const;
/** Counts for an interval, reset after each attempted upload. */
export const clientEvents = [
  'spikes',
  'asset_failure',
  'interrupted',
  'retry',
  'restored',
  'sync_failure',
] as const;

/** A lossy interval report. API timings echo a server-issued W3C trace header. */
export interface BrowserReport {
  version: string;
  browser: (typeof browsers)[number];
  quality: (typeof qualities)[number];
  width: number;
  height: number;
  scale: number;
  heapMiB?: number;
  draws?: number;
  fps?: number;
  frameTime?: number;
  frames: number[];
  latency: number[];
  assets: number[];
  events: Partial<Record<(typeof clientEvents)[number], number>>;
  errors: { fault: (typeof faults)[number]; count: number; frames: [number, number][] }[];
  requests: { token: string; started: number; duration: number; failed: boolean }[];
}
