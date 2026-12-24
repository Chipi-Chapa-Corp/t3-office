import { wrapParcel } from "../world/parcel.ts";
import { carveMotors } from "./carving.ts";

self.addEventListener("message", () => {
  const parcel = wrapParcel(carveMotors());
  self.postMessage(parcel, { transfer: [parcel] });
  self.close();
});
