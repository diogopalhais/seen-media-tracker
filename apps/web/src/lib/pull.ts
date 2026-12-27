/** Pulled this far, releasing refreshes. */
export const PULL_THRESHOLD = 64;

/** How far the page follows a finger that moved `distance`: about 55% at first, then less and less. */
export function pullOffset(distance: number, height: number): number {
  if (distance <= 0) return 0;
  return (distance * 0.55 * height) / (height + 0.55 * distance);
}

/** First part of the query keys a screen shows, so a pull reloads that screen and not every tab. */
export function queriesOn(pathname: string): string[] {
  const [root = '', ...rest] = pathname.split('/').filter(Boolean);
  if (rest[0] === 'wrapped') return ['library'];
  if (rest.length > 0) return ['library-item', 'title', 'season'];
  if (root === 'settings') return ['session', 'steam-status', 'push-config'];
  return [root];
}
