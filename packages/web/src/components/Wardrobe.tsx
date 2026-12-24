import { type PointerEvent, useEffect, useRef, useState } from "react";
import { Backpack, Dices, Footprints, Glasses, PersonStanding, Scissors, Shirt, Snowflake, Undo2 } from "lucide-react";
import { LOOK_OPTIONS, type Look, type LookSlot, decodeLook, encodeLook, randomLook } from "@t3-office/protocol";
import { type Focus, Mirror, type Portrait } from "../lib/people/mirror.ts";
import { canShowPrint } from "../lib/people/prints.ts";
import { areSleevesRolled } from "../lib/people/tailor.ts";
import { ChoiceDialog } from "./ChoiceDialog.tsx";
import "./Wardrobe.css";

interface Row {
  readonly slot: LookSlot;
  readonly label: string;
  readonly focus?: Focus;
  readonly isHidden?: (look: Look) => boolean;
}

interface Section {
  readonly focus: Focus;
  readonly label: string;
  readonly icon: typeof Shirt;
  readonly rows: readonly Row[];
}

const SECTIONS: readonly Section[] = [
  {
    focus: "body",
    label: "Body",
    icon: PersonStanding,
    rows: [{ slot: "skin", label: "Skin" }, { slot: "build", label: "Build" }, { slot: "height", label: "Height" }],
  },
  {
    focus: "hair",
    label: "Hair",
    icon: Scissors,
    rows: [
      { slot: "hair", label: "Style" },
      { slot: "hairColor", label: "Colour" },
    ],
  },
  {
    focus: "face",
    label: "Face",
    icon: Glasses,
    rows: [
      { slot: "glasses", label: "Glasses" },
      { slot: "eyes", label: "Eye colour" },
      { slot: "eyeShape", label: "Eyes" },
      { slot: "brows", label: "Brows" },
      { slot: "nose", label: "Nose" },
      { slot: "freckles", label: "Freckles" },
      { slot: "facialHair", label: "Facial hair" },
    ],
  },
  {
    focus: "top",
    label: "Top",
    icon: Shirt,
    rows: [
      { slot: "top", label: "Style" },
      { slot: "topColor", label: "Colour" },
      { slot: "topAccent", label: "Second colour" },
      { slot: "topPattern", label: "Pattern" },
      { slot: "print", label: "Print", isHidden: (look) => !canShowPrint(look) },
      { slot: "sleeves", label: "Sleeves", isHidden: (look) => !areSleevesRolled({ ...look, sleeves: "rolled" }) },
    ],
  },
  {
    focus: "top",
    label: "Coat",
    icon: Snowflake,
    rows: [
      { slot: "outer", label: "Style" },
      { slot: "outerColor", label: "Colour", isHidden: ({ outer }) => outer === "none" },
      { slot: "scarf", label: "Scarf" },
      { slot: "scarfColor", label: "Scarf colour", isHidden: ({ scarf }) => scarf === "none" },
      { slot: "pin", label: "Pin", focus: "chest" },
    ],
  },
  {
    focus: "bottom",
    label: "Bottom",
    icon: PersonStanding,
    rows: [
      { slot: "bottom", label: "Style", isHidden: ({ top }) => top === "dress" },
      { slot: "bottomColor", label: "Colour", isHidden: ({ top }) => top === "dress" },
      { slot: "cuffs", label: "Cuffs", isHidden: ({ top, bottom }) => top === "dress" || bottom === "shorts" || bottom === "skirt" },
    ],
  },
  {
    focus: "shoes",
    label: "Shoes",
    icon: Footprints,
    rows: [{ slot: "shoes", label: "Style" }, { slot: "shoesColor", label: "Colour" }],
  },
  {
    focus: "bag",
    label: "Extras",
    icon: Backpack,
    rows: [
      { slot: "hat", label: "Hat", focus: "hair" },
      { slot: "hatColor", label: "Hat colour", focus: "hair", isHidden: ({ hat }) => hat === "none" },
      { slot: "bag", label: "Bag" },
      { slot: "bagColor", label: "Bag colour", isHidden: ({ bag }) => bag === "none" },
      { slot: "headphones", label: "Headphones", focus: "hair" },
      { slot: "headphonesColor", label: "Headphones colour", focus: "hair", isHidden: ({ headphones }) => headphones === "none" },
    ],
  },
];

const NAMES: Readonly<Record<string, string>> = {
  sidePart: "Side part",
  fullBeard: "Full beard",
  sun: "Sunglasses",
  tee: "T-shirt",
  denim: "Denim jacket",
  puffer: "Puffer jacket",
  "over-ear": "Over-ear",
  bucket: "Bucket hat",
  straw: "Straw hat",
};

function nameOf(option: string): string {
  return NAMES[option] ?? option.charAt(0).toUpperCase() + option.slice(1);
}

interface WardrobeProps {
  readonly lookCode: string;
  readonly onChange: (lookCode: string) => void;
  readonly onClose: () => void;
}

export function Wardrobe({ lookCode, onChange, onClose }: WardrobeProps) {
  const [section, setSection] = useState<Section>(SECTIONS[0]!);
  const [focus, setFocus] = useState(section.focus);
  const [worn, setWorn] = useState(lookCode);
  const [history, setHistory] = useState<readonly string[]>([]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mirrorRef = useRef<Mirror | null>(null);
  const thumbsRef = useRef(new Map<HTMLCanvasElement, Omit<Portrait, "target">>());
  const dragRef = useRef<number | null>(null);
  const look = decodeLook(worn);
  const rows = section.rows.filter(({ isHidden }) => !isHidden?.(look));

  useEffect(() => {
    const mirror = new Mirror(canvasRef.current!, lookCode);
    mirrorRef.current = mirror;
    return () => mirror.dispose();
  }, []);

  useEffect(() => mirrorRef.current!.look(focus), [focus]);

  useEffect(() => {
    mirrorRef.current!.paint([...thumbsRef.current].map(([target, portrait]) => ({ ...portrait, target })));
  }, [section, worn]);

  const wear = (code: string) => {
    setWorn(code);
    mirrorRef.current!.wear(code);
    onChange(code);
  };
  const change = (code: string) => {
    if (code === worn) return;
    setHistory([...history, worn]);
    wear(code);
  };
  const undo = () => {
    setHistory(history.slice(0, -1));
    wear(history.at(-1)!);
  };
  const drag = ({ clientX }: PointerEvent) => {
    if (dragRef.current === null) return;
    mirrorRef.current!.turn((clientX - dragRef.current) * 0.012);
    dragRef.current = clientX;
  };

  return (
    <ChoiceDialog title="Your look" icon={<Shirt />} className="wardrobe" onClose={onClose}>
      <div className="wardrobe-room">
        <div className="wardrobe-mirror">
          <canvas
            ref={canvasRef}
            aria-label="Your character"
            onPointerDown={(event) => {
              dragRef.current = event.clientX;
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={drag}
            onPointerUp={() => (dragRef.current = null)}
            onPointerCancel={() => (dragRef.current = null)}
          />
          <div className="wardrobe-actions">
            <button type="button" className="btn" onClick={() => change(encodeLook(randomLook(Math.random)))}>
              <Dices size={20} /> Surprise me
            </button>
            <button type="button" className="btn" onClick={undo} disabled={history.length === 0}>
              <Undo2 size={20} /> Undo
            </button>
          </div>
        </div>
        <div className="wardrobe-rack">
          <nav role="tablist" aria-label="Wardrobe">
            {SECTIONS.map((entry) => (
              <button
                key={entry.label}
                type="button"
                role="tab"
                aria-selected={entry === section}
                onClick={() => {
                  setSection(entry);
                  setFocus(entry.focus);
                }}
              >
                <entry.icon size={20} />
                {entry.label}
              </button>
            ))}
          </nav>
          <div className="wardrobe-rows">
            {rows.length === 0 && <p>A dress is worn on its own. Pick another top to choose what goes under it.</p>}
            {rows.map(({ slot, label, focus: closeUp = section.focus }) => (
              <fieldset key={slot}>
                <legend>{label}</legend>
                <div className={typeof look[slot] === "number" ? "wardrobe-swatches" : "wardrobe-options"}>
                  {LOOK_OPTIONS[slot].map((option) => {
                    const code = encodeLook({ ...look, [slot]: option });
                    const pick = () => {
                      setFocus(closeUp);
                      change(code);
                    };
                    return typeof option === "number" ? (
                      <button
                        key={option}
                        type="button"
                        aria-pressed={look[slot] === option}
                        aria-label={`${label} ${LOOK_OPTIONS[slot].findIndex((other) => other === option) + 1}`}
                        style={{ background: `#${option.toString(16).padStart(6, "0")}` }}
                        onClick={pick}
                      />
                    ) : (
                      <button key={option} type="button" aria-pressed={look[slot] === option} onClick={pick}>
                        <canvas
                          ref={(canvas) => {
                            if (!canvas) return;
                            thumbsRef.current.set(canvas, { lookCode: code, focus: closeUp });
                            return () => {
                              thumbsRef.current.delete(canvas);
                            };
                          }}
                        />
                        {nameOf(option)}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            ))}
          </div>
        </div>
      </div>
    </ChoiceDialog>
  );
}
