import { useEffect, useRef } from "react";
import type {
  AvatarState,
  Facing,
  OfficeLayout,
  OfficeZone,
  T3ThreadStatus,
} from "@t3-office/protocol";

export interface OfficeCanvasProps {
  readonly layout: OfficeLayout;
  readonly avatars: readonly AvatarState[];
  readonly selfId: string | null;
  readonly activeZoneId: string | null;
  readonly walkTarget: { x: number; y: number } | null;
  readonly onClearWalkTarget: () => void;
  readonly onMoveSelf: (x: number, y: number, facing: Facing) => void;
  readonly onEnterNewRoomDoor: () => void;
}

function statusColor(status: T3ThreadStatus | null): string {
  switch (status) {
    case "running":
    case "starting":
    case "preparing":
      return "#38bdf8";
    case "completed":
      return "#34d399";
    case "waiting":
    case "queued":
      return "#fbbf24";
    case "failed":
      return "#f87171";
    default:
      return "#64748b";
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawAgentEmployee(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  status: T3ThreadStatus | null,
  time: number,
  isMain: boolean,
): void {
  const isBusy = status === "running" || status === "starting" || status === "preparing";
  const bob = isBusy ? Math.sin(time * 0.008) * 1.8 : 0;
  const radius = isMain ? 15 : 12;

  if (isBusy) {
    const pulse = 1 + Math.sin(time * 0.006) * 0.18;
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y + bob, radius * 1.55 * pulse, 0, Math.PI * 2);
    ctx.strokeStyle = `${color}55`;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.fillStyle = "#0f172a";
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(x, y + bob, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x - 4, y + bob - 1, 2, 0, Math.PI * 2);
  ctx.arc(x + 4, y + bob - 1, 2, 0, Math.PI * 2);
  ctx.fill();

  const dotColor = statusColor(status);
  ctx.fillStyle = dotColor;
  ctx.beginPath();
  ctx.arc(x + radius * 0.72, y + bob - radius * 0.72, 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#080c14";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

function drawZone(
  ctx: CanvasRenderingContext2D,
  zone: OfficeZone,
  isActive: boolean,
  time: number,
): void {
  const { x, y, w, h } = zone.rect;
  const accent = zone.accentColor;

  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, 10);
  if (isActive) {
    ctx.fillStyle = `${accent}24`;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.2;
  } else {
    ctx.fillStyle = zone.kind === "main_desk" ? "rgba(30, 41, 59, 0.72)" : "rgba(15, 23, 42, 0.78)";
    ctx.strokeStyle = zone.kind === "cubicle" ? "rgba(148, 163, 184, 0.24)" : `${accent}55`;
    ctx.lineWidth = 1.25;
  }
  ctx.fill();
  ctx.stroke();

  if (zone.kind === "main_desk" && zone.agentSeat) {
    const deskW = Math.min(w - 56, 176);
    const deskX = x + (w - deskW) / 2;
    const deskY = zone.agentSeat.y + 18;
    drawRoundedRect(ctx, deskX, deskY, deskW, 24, 6);
    ctx.fillStyle = "#1e293b";
    ctx.strokeStyle = "rgba(148, 163, 184, 0.3)";
    ctx.lineWidth = 1;
    ctx.fill();
    ctx.stroke();

    drawRoundedRect(ctx, deskX + deskW / 2 - 26, deskY + 5, 22, 10, 2);
    ctx.fillStyle = statusColor(zone.status);
    ctx.fill();
    drawRoundedRect(ctx, deskX + deskW / 2 + 4, deskY + 5, 22, 10, 2);
    ctx.fillStyle = "#334155";
    ctx.fill();

    drawAgentEmployee(ctx, zone.agentSeat.x, zone.agentSeat.y, accent, zone.status, time, true);

    ctx.fillStyle = "#e2e8f0";
    ctx.font = "600 11px Inter, sans-serif";
    ctx.textAlign = "center";
    const truncated = zone.label.length > 34 ? `${zone.label.slice(0, 33)}…` : zone.label;
    ctx.fillText(truncated, x + w / 2, y + h - 14);
  }

  if (zone.kind === "cubicle" && zone.agentSeat) {
    const deskW = Math.min(w - 22, 74);
    const deskX = x + (w - deskW) / 2;
    const deskY = zone.agentSeat.y + 16;
    drawRoundedRect(ctx, deskX, deskY, deskW, 16, 4);
    ctx.fillStyle = "#1e293b";
    ctx.strokeStyle = "rgba(148, 163, 184, 0.28)";
    ctx.lineWidth = 1;
    ctx.fill();
    ctx.stroke();

    drawAgentEmployee(ctx, zone.agentSeat.x, zone.agentSeat.y, accent, zone.status, time, false);

    ctx.fillStyle = "#cbd5e1";
    ctx.font = "600 10px Inter, sans-serif";
    ctx.textAlign = "center";
    const title = zone.label.length > 15 ? `${zone.label.slice(0, 14)}…` : zone.label;
    ctx.fillText(title, x + w / 2, y + h - 22);

    ctx.fillStyle = "#94a3b8";
    ctx.font = "500 9px Inter, sans-serif";
    const sub = zone.subtitle ?? "Subagent";
    ctx.fillText(sub.length > 16 ? `${sub.slice(0, 15)}…` : sub, x + w / 2, y + h - 9);
  }

  if (zone.kind === "new_room_door") {
    ctx.fillStyle = "#34d399";
    ctx.font = "700 13px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("+ New Room", x + w / 2, y + h / 2 - 4);
    ctx.fillStyle = "#94a3b8";
    ctx.font = "500 11px Inter, sans-serif";
    ctx.fillText("Launch Thread", x + w / 2, y + h / 2 + 14);
  }
  ctx.restore();
}

function drawPlayerAvatar(
  ctx: CanvasRenderingContext2D,
  avatar: AvatarState,
  isSelf: boolean,
  time: number,
): void {
  const { x, y, color, facing, holdingPtt, name } = avatar;
  ctx.save();

  if (holdingPtt) {
    const wave = 1 + Math.sin(time * 0.012) * 0.25;
    ctx.beginPath();
    ctx.arc(x, y, 22 * wave, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(239, 68, 68, 0.78)";
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(x, y, 29 * wave, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(239, 68, 68, 0.28)";
    ctx.lineWidth = 2;
    ctx.stroke();
  } else if (isSelf) {
    ctx.beginPath();
    ctx.arc(x, y, 20, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(56, 189, 248, 0.35)";
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = isSelf ? "#ffffff" : "#0b1120";
  ctx.lineWidth = isSelf ? 2.5 : 2;
  ctx.stroke();

  const eyeOffsetX = facing === "left" ? -3 : facing === "right" ? 3 : 0;
  const eyeOffsetY = facing === "up" ? -3 : facing === "down" ? 2 : 0;
  ctx.fillStyle = "#080c14";
  ctx.beginPath();
  ctx.arc(x - 3.5 + eyeOffsetX, y + eyeOffsetY, 2, 0, Math.PI * 2);
  ctx.arc(x + 3.5 + eyeOffsetX, y + eyeOffsetY, 2, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = "600 11px Inter, sans-serif";
  const label = holdingPtt ? `🎙 ${name}` : name;
  const metrics = ctx.measureText(label);
  const pillW = metrics.width + 14;
  const pillH = 18;
  drawRoundedRect(ctx, x - pillW / 2, y + 18, pillW, pillH, 9);
  ctx.fillStyle = holdingPtt ? "rgba(185, 28, 28, 0.92)" : "rgba(15, 22, 35, 0.88)";
  ctx.fill();
  ctx.strokeStyle = isSelf ? "rgba(56, 189, 248, 0.5)" : "rgba(148, 163, 184, 0.25)";
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = "#f8fafc";
  ctx.textAlign = "center";
  ctx.fillText(label, x, y + 31);
  ctx.restore();
}

export function OfficeCanvas(props: OfficeCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  const localPosRef = useRef<{ x: number; y: number; facing: Facing } | null>(null);
  const clickTargetRef = useRef<{ x: number; y: number } | null>(null);
  const keysRef = useRef(new Set<string>());
  const lastBroadcastRef = useRef(0);
  const cameraRef = useRef({ x: 300, y: 450 });
  const doorTriggeredRef = useRef(false);

  useEffect(() => {
    if (props.walkTarget) {
      clickTargetRef.current = props.walkTarget;
      props.onClearWalkTarget();
    }
  }, [props.walkTarget, props.onClearWalkTarget]);

  useEffect(() => {
    const self = props.avatars.find((a) => a.id === props.selfId);
    if (self && !localPosRef.current) {
      localPosRef.current = { x: self.x, y: self.y, facing: self.facing };
      cameraRef.current = { x: self.x, y: self.y };
    }
  }, [props.avatars, props.selfId]);

  useEffect(() => {
    const isTyping = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isTyping(e.target)) return;
      const key = e.key.toLowerCase();
      if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(key)) {
        e.preventDefault();
        keysRef.current.add(key);
        clickTargetRef.current = null;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
    };
    const onBlur = () => {
      keysRef.current.clear();
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  useEffect(() => {
    let frameId = 0;
    let prevTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min((now - prevTime) / 1000, 0.05);
      prevTime = now;

      const { layout, avatars, selfId, activeZoneId, onMoveSelf, onEnterNewRoomDoor } =
        propsRef.current;

      const pos = localPosRef.current;
      if (pos && selfId) {
        let dx = 0;
        let dy = 0;
        const keys = keysRef.current;
        if (keys.has("w") || keys.has("arrowup")) dy -= 1;
        if (keys.has("s") || keys.has("arrowdown")) dy += 1;
        if (keys.has("a") || keys.has("arrowleft")) dx -= 1;
        if (keys.has("d") || keys.has("arrowright")) dx += 1;

        const speed = 285;
        let moved = false;
        let arrived = false;

        if (dx !== 0 || dy !== 0) {
          const len = Math.hypot(dx, dy);
          pos.x += (dx / len) * speed * dt;
          pos.y += (dy / len) * speed * dt;
          if (Math.abs(dx) >= Math.abs(dy)) {
            pos.facing = dx > 0 ? "right" : "left";
          } else {
            pos.facing = dy > 0 ? "down" : "up";
          }
          moved = true;
        } else if (clickTargetRef.current) {
          const tx = clickTargetRef.current.x - pos.x;
          const ty = clickTargetRef.current.y - pos.y;
          const dist = Math.hypot(tx, ty);
          if (dist < 6) {
            pos.x = clickTargetRef.current.x;
            pos.y = clickTargetRef.current.y;
            clickTargetRef.current = null;
            moved = true;
            arrived = true;
          } else {
            const step = Math.min(dist, speed * 1.15 * dt);
            pos.x += (tx / dist) * step;
            pos.y += (ty / dist) * step;
            if (Math.abs(tx) >= Math.abs(ty)) {
              pos.facing = tx > 0 ? "right" : "left";
            } else {
              pos.facing = ty > 0 ? "down" : "up";
            }
            moved = true;
          }
        }

        if (moved) {
          pos.x = Math.max(24, Math.min(layout.width - 24, pos.x));
          pos.y = Math.max(24, Math.min(layout.height - 24, pos.y));
          if (arrived || now - lastBroadcastRef.current >= 50) {
            lastBroadcastRef.current = now;
            onMoveSelf(Math.round(pos.x), Math.round(pos.y), pos.facing);
          }

          const d = layout.newRoomDoor.rect;
          const insideDoor =
            pos.x >= d.x && pos.x <= d.x + d.w && pos.y >= d.y && pos.y <= d.y + d.h;
          if (insideDoor && !doorTriggeredRef.current) {
            doorTriggeredRef.current = true;
            onEnterNewRoomDoor();
          } else if (!insideDoor) {
            doorTriggeredRef.current = false;
          }
        }

        cameraRef.current.x += (pos.x - cameraRef.current.x) * Math.min(1, dt * 8);
        cameraRef.current.y += (pos.y - cameraRef.current.y) * Math.min(1, dt * 8);
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const rect = canvas.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        const targetW = Math.floor(rect.width * dpr);
        const targetH = Math.floor(rect.height * dpr);
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.fillStyle = "#070b13";
          ctx.fillRect(0, 0, rect.width, rect.height);

          const offsetX = rect.width / 2 - cameraRef.current.x;
          const offsetY = rect.height / 2 - cameraRef.current.y;

          ctx.save();
          ctx.translate(offsetX, offsetY);

          ctx.strokeStyle = "rgba(148, 163, 184, 0.055)";
          ctx.lineWidth = 1;
          const grid = 40;
          for (let gx = 0; gx <= layout.width; gx += grid) {
            ctx.beginPath();
            ctx.moveTo(gx, 0);
            ctx.lineTo(gx, layout.height);
            ctx.stroke();
          }
          for (let gy = 0; gy <= layout.height; gy += grid) {
            ctx.beginPath();
            ctx.moveTo(0, gy);
            ctx.lineTo(layout.width, gy);
            ctx.stroke();
          }

          const hw = layout.hallwayRect;
          drawRoundedRect(ctx, hw.x, hw.y, hw.w, hw.h, 16);
          ctx.fillStyle = "rgba(15, 23, 42, 0.7)";
          ctx.fill();
          ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
          ctx.lineWidth = 1.5;
          ctx.stroke();

          ctx.fillStyle = "rgba(148, 163, 184, 0.35)";
          ctx.font = "600 11px Inter, sans-serif";
          ctx.textAlign = "left";
          ctx.fillText("HALLWAY — NEUTRAL ZONE (WALK INTO A DESK OR CUBICLE TO TALK)", hw.x + 20, hw.y + 24);

          for (const room of layout.rooms) {
            const r = room.rect;
            drawRoundedRect(ctx, r.x, r.y, r.w, r.h, 16);
            ctx.fillStyle = "#0e1524";
            ctx.fill();
            ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
            ctx.lineWidth = 2;
            ctx.stroke();

            const dr = room.doorRect;
            ctx.fillStyle = "#0e1524";
            ctx.fillRect(dr.x, dr.y, dr.w, dr.h);
            ctx.strokeStyle = "rgba(56, 189, 248, 0.45)";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(dr.x, dr.y + dr.h / 2);
            ctx.lineTo(dr.x + dr.w, dr.y + dr.h / 2);
            ctx.stroke();

            ctx.fillStyle = "#94a3b8";
            ctx.font = "600 10px Inter, sans-serif";
            ctx.textAlign = "left";
            ctx.fillText(room.projectName.toUpperCase(), r.x + 16, r.y + 18);
          }

          for (const zone of layout.zones) {
            drawZone(ctx, zone, zone.id === activeZoneId, now);
          }
          drawZone(ctx, layout.newRoomDoor, layout.newRoomDoor.id === activeZoneId, now);

          if (clickTargetRef.current) {
            ctx.beginPath();
            ctx.arc(clickTargetRef.current.x, clickTargetRef.current.y, 7, 0, Math.PI * 2);
            ctx.strokeStyle = "rgba(56, 189, 248, 0.7)";
            ctx.lineWidth = 2;
            ctx.stroke();
          }

          for (const avatar of avatars) {
            const isSelf = avatar.id === selfId;
            const rendered: AvatarState =
              isSelf && localPosRef.current
                ? {
                    ...avatar,
                    x: localPosRef.current.x,
                    y: localPosRef.current.y,
                    facing: localPosRef.current.facing,
                  }
                : avatar;
            drawPlayerAvatar(ctx, rendered, isSelf, now);
          }

          ctx.restore();
        }
      }

      frameId = requestAnimationFrame(tick);
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, []);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const worldX = e.clientX - rect.left - rect.width / 2 + cameraRef.current.x;
    const worldY = e.clientY - rect.top - rect.height / 2 + cameraRef.current.y;

    const d = props.layout.newRoomDoor.rect;
    if (worldX >= d.x && worldX <= d.x + d.w && worldY >= d.y && worldY <= d.y + d.h) {
      props.onEnterNewRoomDoor();
      return;
    }

    clickTargetRef.current = {
      x: Math.max(24, Math.min(props.layout.width - 24, worldX)),
      y: Math.max(24, Math.min(props.layout.height - 24, worldY)),
    };
  };

  return (
    <div className="stage-wrap">
      <canvas
        ref={canvasRef}
        className="stage-canvas"
        onClick={handleCanvasClick}
        aria-label="T3 Virtual Office Floor"
      />
      <div className="stage-hud">
        <div className="hud-chip">WASD / Arrows or Click to walk</div>
        <div className="hud-chip">Hold Space or PTT button to dictate via T3</div>
      </div>
    </div>
  );
}
