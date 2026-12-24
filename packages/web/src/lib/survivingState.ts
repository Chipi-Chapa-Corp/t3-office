import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { pageValue, setPageValue } from "./pageState.ts";

export function useSurvivingState<T>(key: string, initial: T): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => pageValue(key, () => initial));
  useEffect(() => setPageValue(key, value), [key, value]);
  return [value, setValue];
}
