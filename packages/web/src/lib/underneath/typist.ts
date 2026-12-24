import type { Carver } from "../world/carver.ts";
import type { Vec } from "../world/sculptor.ts";
import { carriage, desk, machine, page } from "./furniture.ts";
import { sitting } from "./habit.ts";
import { CARRIAGE, HABITS, MACHINE, PAGE_BEHIND } from "./seat.ts";

const [PAIL, HOOP, WATER, PINE, STRAND, DIRTY] = [0x5d7480, 0x3b4a52, 0x39454a, 0x8a6a44, 0xcfc6ae, 0xa59b82] as const;

export const hooded = (a: Carver): void => sitting(a, HABITS[0]!, true);

export function typewriter(a: Carver, [x, y, z]: Vec): void {
  machine(a, [x, y, z]);
  const carried: Vec = [x, y + CARRIAGE[1] - MACHINE[1], z + CARRIAGE[2] - MACHINE[2]];
  a.at(carried, [0, 0, 0], () => carriage(a));
  a.at([carried[0], carried[1] - PAGE_BEHIND, carried[2] - 0.04], [0, 0, Math.PI], () => page(a));
}

export function writingDesk(a: Carver): void {
  desk(a, "papers");
  typewriter(a, MACHINE);
}

export function mop(a: Carver): void {
  a.lathe([[0.108, 0], [0.112, 0.012], [0.145, 0.26], [0.152, 0.264], [0.152, 0.272], [0.14, 0.27], [0.126, 0.18]], [0, 0, 0], PAIL, 22, { smooth: 45, isOpen: true });
  for (const [radius, z] of [[0.119, 0.05], [0.137, 0.19]] as const) a.ring(radius, 0.005, [0, 0, z], HOOP, 22, 6);
  a.cylinder(0.128, 0.004, [0, 0, 0.188], WATER, 0, 22);
  a.tube([[-0.146, 0, 0.255], [-0.12, -0.12, 0.16], [0, -0.185, 0.115], [0.12, -0.12, 0.16], [0.146, 0, 0.255]], 0.0045, HOOP, 6, { smooth: 80 });
  a.tube([[0.02, 0.02, 0.24], [0.09, 0.17, 1.42]], 0.014, PINE, 9, { smooth: 60 });
  a.ball(0.0165, [0.09, 0.17, 1.42], PINE, 1);
  a.tube([[-0.035, 0.015, 0.29], [0.075, 0.035, 0.29]], 0.017, HOOP, 7, { smooth: 60 });
  for (let i = 0; i < 26; i += 1) {
    const angle = i * 2.4;
    const [x, y, reach] = [0.02 + Math.cos(angle) * 0.035, 0.025 + Math.sin(angle) * 0.02, 0.05 + a.random() * 0.05];
    a.tube([[x, y, 0.29], [x + Math.cos(angle) * reach * 0.6, y + Math.sin(angle) * reach * 0.6, 0.23], [x + Math.cos(angle) * reach, y + Math.sin(angle) * reach, 0.14 + a.random() * 0.04]], 0.0062, i % 3 ? STRAND : DIRTY, 5, { smooth: 80 });
  }
}
