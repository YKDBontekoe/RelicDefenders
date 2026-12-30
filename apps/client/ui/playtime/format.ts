/** Round down so the screen never claims time that has not been played yet. */
export function playedTime(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  if (minutes < 1) return seconds > 0 ? 'Under 1 min' : '0 min';
  const hours = Math.floor(minutes / 60);
  if (!hours) return minutes + ' min';
  const rest = minutes % 60;
  return hours.toLocaleString('en-US') + ' h' + (rest && hours < 100 ? ' ' + rest + ' min' : '');
}
/** Days are UTC on the server, so name them in UTC too. */
export function dayLabel(day: number, today: number) {
  if (day === today) return 'Today';
  return new Date(day * 86400000).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}
/** One decimal below ten percent, so a small part of a large total still reads as something. */
export function share(part: number, whole: number) {
  if (!part || !whole) return '0%';
  const percent = (part / whole) * 100;
  if (percent < 0.1) return 'Under 0.1%';
  return (percent < 10 ? Math.floor(percent * 10) / 10 : Math.floor(percent)) + '%';
}
