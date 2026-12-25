import type { Memory } from "./egg.ts";

const PREFIX = "t3-office:egg:";

export const ownMemory: Memory = {
  read: (name) => localStorage.getItem(PREFIX + name),
  write: (name, what) => localStorage.setItem(PREFIX + name, what),
};
