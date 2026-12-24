import { Check, Disc3, Paintbrush, Pause, Play, Trash2 } from "lucide-react";
import { SPRAY_PAINT_COLORS, VINYL_TRACKS, type VinylTrackId } from "@t3-office/protocol";
import { ChoiceDialog } from "./ChoiceDialog.tsx";
import "./FurnitureShop.css";

const atlas = new URL("./shop.webp", import.meta.url).href;
const canCenters = {
  red: 176, blue: 473, green: 769, yellow: 1064, magenta: 1360,
};

function Product({ crop }: { readonly crop: string }) {
  return (
    <span className="shop-product">
      <svg viewBox={crop} aria-hidden="true">
        <image href={atlas} width="1536" height="1024" />
      </svg>
    </span>
  );
}

interface ShopProps<T> {
  readonly onEquip: (item: T | null) => void;
  readonly onClose: () => void;
}

export function SprayShop({ color, graffitiCount, onEquip, onClear, onClose }: ShopProps<string> & {
  readonly color: string | null;
  readonly graffitiCount: number;
  readonly onClear: () => void;
}) {
  return (
    <ChoiceDialog title="Spray paint" icon={<Paintbrush />} onClose={onClose}>
      <div className="shop-display shop-paint">
        {SPRAY_PAINT_COLORS.map((paint) => {
          const equipped = color?.toLowerCase() === paint.hex;
          return (
            <button key={paint.id} type="button" aria-pressed={equipped} onClick={() => onEquip(paint.hex)}>
              <Product crop={`${canCenters[paint.id] - 68} 342 136 327`} />
              {paint.name}
              {equipped && <Check size={18} />}
            </button>
          );
        })}
      </div>
      {color && <button className="btn" type="button" onClick={() => onEquip(null)}>Put away</button>}
      {graffitiCount > 0 && (
        <button type="button" className="btn spray-clear-btn" onClick={onClear}>
          <Trash2 size={18} /> Wipe office graffiti ({graffitiCount})
        </button>
      )}
    </ChoiceDialog>
  );
}

export function VinylPlayer({ track, playing, onPlay, onClose }: {
  readonly track: VinylTrackId;
  readonly playing: boolean;
  readonly onPlay: (id: VinylTrackId | null) => void;
  readonly onClose: () => void;
}) {
  const Control = playing ? Pause : Play;
  return (
    <ChoiceDialog title="Vinyl" icon={<Disc3 />} onClose={onClose}>
      <div className="shop-player">
        <button className="shop-turntable" type="button" onClick={() => onPlay(playing ? null : track)}>
          <Product crop="400 669 712 355" />
          <span><Control size={18} fill="currentColor" /> {playing ? "Pause" : "Play"}</span>
        </button>
        <div className="choice-list">
          {VINYL_TRACKS.map(({ id, title, vibe }, index) => {
            const active = playing && track === id;
            return (
              <button key={id} type="button" aria-pressed={active} onClick={() => onPlay(id)}>
                {active ? <Disc3 size={20} /> : <span>{String(index + 1).padStart(2, "0")}</span>}
                <span>{title}<small>{vibe}</small></span>
              </button>
            );
          })}
        </div>
      </div>
    </ChoiceDialog>
  );
}
