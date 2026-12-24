const releases: (() => void)[] = [];

export function onReplaced(release: () => void): void {
  releases.push(release);
}

export function releaseVersion(): void {
  for (const release of releases) release();
}
