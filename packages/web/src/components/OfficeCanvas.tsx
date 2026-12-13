import { useEffect, useRef } from "react";
import type {
  AvatarState,
  Facing,
  OfficeLayout,
  OfficeZone,
  T3ThreadStatus,
} from "@t3-office/protocol";
import {
  createHallwayTilePattern,
  createWoodFloorPattern,
  drawLoungeProps,
  drawOfficeChair,
  drawPixelCharacter,
  drawPlant,
  drawWorkstationDesk,
} from "../lib/officeSprites.ts";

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

function statusDotColor(status: T3ThreadStatus | null): string {
  switch (status) {
    case "running":
    case "starting":
    case "preparing":
      return "#0ea5e9";
    case "completed":
      return "#10b981";
    case "waiting":
    case "queued":
      return "#f59e0b";
    case "failed":
      return "#ef4444";
    default:
      return "#64748b";
  }
}

function drawWallFrame(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  door: { x: number; y: number; w: number; h: number },
): void {
  const wallT = 10;
  ctx.save();
  ctx.fillStyle = "#2b3445";
  ctx.fillRect(x, y, w, wallT);
  ctx.fillRect(x, y + h - wallT, w, wallT);
  ctx.fillRect(x, y, wallT, h);
  ctx.fillRect(x + w - wallT, y, wallT, h);

  ctx.fillStyle = "#414e66";
  ctx.fillRect(x, y + wallT, w, 6);

  ctx.fillStyle = "#d9d4cb";
  ctx.fillRect(door.x, door.y, door.w, door.h);
  ctx.fillStyle = "#a8744f";
  ctx.fillRect(door.x - 4, door.y, 4, door.h);
  ctx.fillRect(door.x + door.w, door.y, 4, door.h);
  ctx.restore();
}

function drawDeskOrCubicle(
  ctx: CanvasRenderingContext2D,
  zone: OfficeZone,
  isActive: boolean,
  time: number,
): void {
  const { x, y, w, h } = zone.rect;

  ctx.save();
  if (isActive) {
    ctx.fillStyle = "rgba(56, 189, 248, 0.2)";
    ctx.beginPath();
    ctx.roundRect(x + 2, y + 2, w - 4, h - 4, 8);
    ctx.fill();
    ctx.strokeStyle = "#0284c7";
    ctx.lineWidth = 2.5;
    ctx.setLineDash([6, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  if (zone.kind === "main_desk") {
    const deskW = Math.min(w - 60, 180);
    const deskH = 38;
    const deskX = x + (w - deskW) / 2;
    const deskY = y + 48;
    const agentX = x + w / 2;
    const agentY = y + 34;

    ctx.fillStyle = "rgba(15, 23, 42, 0.1)";
    ctx.beginPath();
    ctx.roundRect(x + 8, y + 12, w - 16, h - 20, 8);
    ctx.fill();

    drawOfficeChair(ctx, agentX, agentY);
    drawPixelCharacter(ctx, {
      x: agentX,
      y: agentY - 2,
      seed: zone.id,
      shirtColor: zone.accentColor,
      facing: "down",
      walking: false,
      speaking: false,
      isAgent: true,
      status: zone.status,
      time,
    });
    drawWorkstationDesk(ctx, deskX, deskY, deskW, deskH, zone.status, time, true);

    const title = zone.label.length > 32 ? `${zone.label.slice(0, 31)}…` : zone.label;
    ctx.font = "600 11px Inter, sans-serif";
    const badgeW = Math.min(w - 16, ctx.measureText(title).width + 26);
    const bx = x + (w - badgeW) / 2;
    const by = y + h - 20;
    ctx.fillStyle = isActive ? "#0f172a" : "rgba(15, 23, 42, 0.82)";
    ctx.beginPath();
    ctx.roundRect(bx, by, badgeW, 18, 6);
    ctx.fill();
    ctx.fillStyle = statusDotColor(zone.status);
    ctx.beginPath();
    ctx.arc(bx + 10, by + 9, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f8fafc";
    ctx.textAlign = "left";
    ctx.fillText(title, bx + 18, by + 13);
  }

  if (zone.kind === "cubicle") {
    ctx.strokeStyle = "#5b6472";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x + 2, y + h - 8);
    ctx.lineTo(x + 2, y + 4);
    ctx.lineTo(x + w - 2, y + 4);
    ctx.lineTo(x + w - 2, y + h - 8);
    ctx.stroke();

    const deskW = Math.min(w - 22, 86);
    const deskH = 30;
    const deskX = x + (w - deskW) / 2;
    const deskY = y + 44;
    const agentX = x + w / 2;
    const agentY = y + 32;

    drawOfficeChair(ctx, agentX, agentY);
    drawPixelCharacter(ctx, {
      x: agentX,
      y: agentY - 2,
      seed: zone.id,
      shirtColor: zone.accentColor,
      facing: "down",
      walking: false,
      speaking: false,
      isAgent: true,
      status: zone.status,
      time,
    });
    drawWorkstationDesk(ctx, deskX, deskY, deskW, deskH, zone.status, time, false);

    const title = zone.label.length > 15 ? `${zone.label.slice(0, 14)}…` : zone.label;
    ctx.font = "600 10px Inter, sans-serif";
    const badgeW = Math.min(w - 8, ctx.measureText(title).width + 20);
    const bx = x + (w - badgeW) / 2;
    const by = y + h - 19;
    ctx.fillStyle = isActive ? "#0f172a" : "rgba(15, 23, 42, 0.84)";
    ctx.beginPath();
    ctx.roundRect(bx, by, badgeW, 16, 5);
    ctx.fill();
    ctx.fillStyle = statusDotColor(zone.status);
    ctx.beginPath();
    ctx.arc(bx + 8, by + 8, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f8fafc";
    ctx.textAlign = "left";
    ctx.fillText(title, bx + 15, by + 11.5);
  }

  if (zone.kind === "new_room_door") {
    ctx.fillStyle = "#d9d4cb";
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();
    ctx.strokeStyle = isActive ? "#059669" : "#10b981";
    ctx.lineWidth = 2.5;
    ctx.setLineDash([6, 4]);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = "#065f46";
    ctx.font = "700 12px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("+ New Office", x + w / 2, y + h / 2 - 4);
    ctx.fillStyle = "#047857";
    ctx.font = "500 10px Inter, sans-serif";
    ctx.fillText("Launch T3 Thread", x + w / 2, y + h / 2 + 12);
  }

  ctx.restore();
}

export function OfficeCanvas(props: OfficeCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  const localPosRef = useRef<{ x: number; y: number; facing: Facing; walking: boolean } | null>(
    null,
  );
  const clickTargetRef = useRef<{ x: number; y: number } | null>(null);
  const keysRef = useRef(new Set<string>());
  const lastBroadcastRef = useRef(0);
  const cameraRef = useRef({ x: 300, y: 450 });
  const doorTriggeredRef = useRef(false);
  const patternsRef = useRef<{
    wood: CanvasPattern | null;
    hallway: CanvasPattern | null;
  } | null>(null);

  useEffect(() => {
    if (props.walkTarget) {
      clickTargetRef.current = props.walkTarget;
      props.onClearWalkTarget();
    }
  }, [props.walkTarget, props.onClearWalkTarget]);

  useEffect(() => {
    const self = props.avatars.find((a) => a.id === props.selfId);
    if (self && !localPosRef.current) {
      localPosRef.current = { x: self.x, y: self.y, facing: self.facing, walking: false };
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
      const key = e.key.toLowerCase();
      if (keysRef.current.delete(key) && localPosRef.current) {
        propsRef.current.onMoveSelf(
          Math.round(localPosRef.current.x),
          Math.round(localPosRef.current.y),
          localPosRef.current.facing,
        );
      }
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

        const speed = 290;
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

        pos.walking = moved && !arrived;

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
          if (!patternsRef.current) {
            patternsRef.current = {
              wood: createWoodFloorPattern(ctx),
              hallway: createHallwayTilePattern(ctx),
            };
          }

          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.imageSmoothingEnabled = false;
          ctx.fillStyle = "#1b2230";
          ctx.fillRect(0, 0, rect.width, rect.height);

          const offsetX = Math.round(rect.width / 2 - cameraRef.current.x);
          const offsetY = Math.round(rect.height / 2 - cameraRef.current.y);

          ctx.save();
          ctx.translate(offsetX, offsetY);

          const hw = layout.hallwayRect;
          ctx.fillStyle = patternsRef.current.hallway ?? "#d9d4cb";
          ctx.fillRect(hw.x, hw.y, hw.w, hw.h);
          ctx.strokeStyle = "#2b3445";
          ctx.lineWidth = 8;
          ctx.strokeRect(hw.x, hw.y, hw.w, hw.h);

          drawLoungeProps(ctx, hw.x, hw.y, hw.w, hw.h);

          for (const room of layout.rooms) {
            const r = room.rect;
            ctx.fillStyle = patternsRef.current.wood ?? "#c49a6c";
            ctx.fillRect(r.x, r.y, r.w, r.h);

            drawWallFrame(ctx, r.x, r.y, r.w, r.h, room.doorRect);
            drawPlant(ctx, r.x + 24, r.y + 30);
            drawPlant(ctx, r.x + r.w - 24, r.y + 30);

            ctx.font = "700 10px Inter, sans-serif";
            const tag = room.projectName.toUpperCase();
            const tagW = ctx.measureText(tag).width + 16;
            ctx.fillStyle = "#1e293b";
            ctx.beginPath();
            ctx.roundRect(r.x + 14, r.y - 10, tagW, 18, 5);
            ctx.fill();
            ctx.fillStyle = "#e2e8f0";
            ctx.textAlign = "left";
            ctx.fillText(tag, r.x + 22, r.y + 2);
          }

          for (const zone of layout.zones) {
            drawDeskOrCubicle(ctx, zone, zone.id === activeZoneId, now);
          }
          drawDeskOrCubicle(
            ctx,
            layout.newRoomDoor,
            layout.newRoomDoor.id === activeZoneId,
            now,
          );

          if (clickTargetRef.current) {
            ctx.beginPath();
            ctx.arc(clickTargetRef.current.x, clickTargetRef.current.y, 6, 0, Math.PI * 2);
            ctx.strokeStyle = "#0284c7";
            ctx.lineWidth = 2;
            ctx.stroke();
          }

          const sortedAvatars = [...avatars].sort((a, b) => a.y - b.y);
          for (const avatar of sortedAvatars) {
            const isSelf = avatar.id === selfId;
            const x = isSelf && localPosRef.current ? localPosRef.current.x : avatar.x;
            const y = isSelf && localPosRef.current ? localPosRef.current.y : avatar.y;
            const facing =
              isSelf && localPosRef.current ? localPosRef.current.facing : avatar.facing;
            const walking = isSelf && localPosRef.current ? localPosRef.current.walking : false;
            drawPixelCharacter(ctx, {
              x,
              y,
              seed: avatar.id,
              shirtColor: avatar.color,
              facing,
              walking,
              speaking: avatar.holdingPtt,
              isAgent: false,
              label: avatar.name,
              highlightSelf: isSelf,
              time: now,
            });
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
        <div className="hud-chip">WASD / Click to walk · Space to talk</div>
      </div>
    </div>
  );
}
