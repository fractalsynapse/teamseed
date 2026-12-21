let clock: (() => Date | undefined) | undefined;

export function setWorkspaceReferenceTime(read: () => Date | undefined) {
  if (clock) throw new Error('A workspace reference clock is already active.');
  clock = read;
  return () => { clock = undefined; };
}

export function visualReferenceTime() {
  return clock?.();
}
