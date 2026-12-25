import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Check, ChevronDown, FilePlus2, Folder, Search, X } from "lucide-react";
import type { T3Project } from "@t3-office/protocol";
import { useBackdropDismiss } from "../lib/useBackdropDismiss.ts";

interface ChoiceDialogProps {
  readonly title: string;
  readonly icon: ReactNode;
  readonly className?: string;
  readonly onClose: () => void;
  readonly children: ReactNode;
}

export function ChoiceDialog({ title, icon, className = "", onClose, children }: ChoiceDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const backdropDismiss = useBackdropDismiss(onClose);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className={`choice-dialog ${className}`}
      aria-label={title}
      onCancel={onClose}
      onKeyDown={(event) => event.stopPropagation()}
      {...backdropDismiss}
    >
      <div className="choice-panel">
        <header>
          {icon}
          <h2>{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

export function ProjectPicker({ projects, selected, onSelect }: {
  readonly projects: readonly T3Project[];
  readonly selected: T3Project | undefined;
  readonly onSelect: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const searchInput = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    if (open) searchInput.current!.focus();
  }, [open]);

  const close = () => {
    setOpen(false);
    setSearch("");
  };
  const choose = (id: string) => {
    onSelect(id);
    close();
  };
  const query = search.trim().toLowerCase();
  const matches = query
    ? projects.filter(({ name, path }) => name.toLowerCase().includes(query) || path.toLowerCase().includes(query))
    : projects;

  return (
    <>
      <button
        type="button"
        className="world-composer-summary"
        aria-haspopup="dialog"
        aria-expanded={open}
        title="Choose project"
        onClick={() => setOpen(true)}
      >
        <Folder size={18} />
        <span>{selected?.name ?? "Scratch"}</span>
        <ChevronDown size={16} />
      </button>
      {open && (
        <ChoiceDialog title="Choose project" icon={<Folder />} onClose={close}>
          <label className="picker-search">
            <Search size={19} />
            <input
              ref={searchInput}
              type="search"
              placeholder="Search by name or path"
              aria-label="Search projects"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.nativeEvent.isComposing && matches[0]) {
                  event.preventDefault();
                  choose(matches[0].id);
                }
              }}
            />
          </label>
          <div className="choice-list">
            {matches.map(({ id, name, path }) => (
              <button key={id} type="button" aria-pressed={id === selected?.id} onClick={() => choose(id)}>
                <Folder size={20} />
                <span>
                  {name}
                  <small className="project-path" title={path} dir="rtl"><bdi dir="ltr">{path}</bdi></small>
                </span>
                {id === selected?.id && <Check size={20} />}
              </button>
            ))}
            {!matches.length && <div className="picker-empty">{query ? "No matching projects" : "No projects yet"}</div>}
          </div>
          <button type="button" className="btn" aria-pressed={!selected} onClick={() => choose("__scratch__")}>
            <FilePlus2 size={19} /> Scratch
            {!selected && <Check size={18} />}
          </button>
        </ChoiceDialog>
      )}
    </>
  );
}
