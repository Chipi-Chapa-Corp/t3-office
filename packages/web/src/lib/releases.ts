const releases: (() => void)[] = [];

export function onRelease(release: () => void): void {
  releases.push(release);
}

export function releaseAll(): void {
  for (const release of releases) release();
}
