import { useRef, type MouseEvent } from "react";

const isOnBackdrop = (event: MouseEvent) => event.target === event.currentTarget;

export function useBackdropDismiss(onDismiss: () => void) {
  const pressedAndReleasedOnBackdrop = useRef(false);

  return {
    onMouseDownCapture: (event: MouseEvent) => {
      pressedAndReleasedOnBackdrop.current = isOnBackdrop(event);
    },
    onMouseUpCapture: (event: MouseEvent) => {
      pressedAndReleasedOnBackdrop.current &&= isOnBackdrop(event);
    },
    onClick: (event: MouseEvent) => {
      if (pressedAndReleasedOnBackdrop.current && isOnBackdrop(event)) onDismiss();
    },
  };
}
