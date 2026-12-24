import { useEffect, useState, type Dispatch, type SetStateAction } from "react";

const page = globalThis as typeof globalThis & { __T3_OFFICE_PAGE__?: Map<string, unknown> };
const values = (page.__T3_OFFICE_PAGE__ ??= new Map());

export function pageValue<T>(key: string, create: () => T): T {
  if (!values.has(key)) values.set(key, create());
  return values.get(key) as T;
}

export function setPageValue(key: string, value: unknown): void {
  values.set(key, value);
}

export function useSurvivingState<T>(key: string, initial: T): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => pageValue(key, () => initial));
  useEffect(() => setPageValue(key, value), [key, value]);
  return [value, setValue];
}
