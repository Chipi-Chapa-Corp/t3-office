import { memo, useEffect, useMemo, useRef, useState } from "react";
import {
  Brain,
  Check,
  ChevronDown,
  Compass,
  Gauge,
  Search,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Star,
  Zap,
} from "lucide-react";
import type {
  T3InteractionMode,
  T3ModelDescriptor,
  T3ModelOption,
  T3ModelOptionValue,
  T3ModelSelection,
  T3ProviderDescriptor,
  T3RuntimeMode,
} from "@t3-office/protocol";
import { ProviderLogo } from "./ProviderLogos.tsx";

export interface ModelSelectorBarProps {
  readonly providers: readonly T3ProviderDescriptor[];
  readonly selection: T3ModelSelection | null;
  readonly runtimeMode: T3RuntimeMode;
  readonly interactionMode: T3InteractionMode;
  readonly canEditModes: boolean;
  readonly disabled?: boolean;
  readonly onChangeSelection: (next: T3ModelSelection) => void;
  readonly onChangeRuntimeMode?: (next: T3RuntimeMode) => void;
  readonly onChangeInteractionMode?: (next: T3InteractionMode) => void;
}

const ALL_RUNTIME_MODES: readonly T3RuntimeMode[] = [
  "approval-required",
  "auto-accept-edits",
  "auto",
  "full-access",
];

const RUNTIME_MODE_META: Record<
  T3RuntimeMode,
  { readonly label: string; readonly description: string; readonly tone: string }
> = {
  "approval-required": {
    label: "Approval",
    description: "Ask before edits & commands",
    tone: "#fbbf24",
  },
  "auto-accept-edits": {
    label: "Accept Edits",
    description: "Auto-approve file edits",
    tone: "#38bdf8",
  },
  auto: {
    label: "Auto",
    description: "Autonomous safe actions",
    tone: "#a78bfa",
  },
  "full-access": {
    label: "Full Access",
    description: "Unrestricted execution",
    tone: "#34d399",
  },
};

const INTERACTION_MODE_META: Record<
  T3InteractionMode,
  { readonly label: string; readonly description: string }
> = {
  default: {
    label: "Default",
    description: "Execute tasks directly",
  },
  plan: {
    label: "Plan",
    description: "Draft plan before editing",
  },
};

const VALUE_LABELS: Readonly<Record<string, string>> = {
  none: "Off",
  off: "Off",
  on: "On",
  minimal: "Minimal",
  low: "Low",
  medium: "Medium",
  high: "High",
  xhigh: "XHigh",
  max: "Max",
  ultrathink: "Ultrathink",
  priority: "Priority",
  default: "Default",
  standard: "Standard",
  flex: "Flex",
  fast: "Fast",
};

const OPTION_LABELS: Readonly<Record<string, string>> = {
  reasoningEffort: "Reasoning",
  effort: "Reasoning",
  thought_level: "Reasoning",
  thinkingEffort: "Reasoning",
  variant: "Reasoning",
  serviceTier: "Tier",
  fastMode: "Fast",
  ultracode: "Ultracode",
  webSearch: "Web",
};

type OpenMenu = "model" | "runtime" | "interaction" | `opt:${string}` | null;

export function getDefaultOptionsForModel(
  model: T3ModelDescriptor,
): Record<string, T3ModelOptionValue> | undefined {
  if (!model.options || model.options.length === 0) return undefined;
  const result: Record<string, T3ModelOptionValue> = {};
  for (const opt of model.options) {
    if (opt.default !== undefined) {
      result[opt.id] = opt.default;
    } else if (opt.values.length > 0) {
      result[opt.id] = opt.values[0]!;
    }
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

export function getDefaultModelSelection(
  providers: readonly T3ProviderDescriptor[],
): T3ModelSelection | null {
  for (const provider of providers) {
    const favorite = provider.models.find((m) => m.favorite);
    if (favorite) {
      return {
        provider: provider.driverKind,
        instanceId: provider.providerInstanceId,
        model: favorite.id,
        options: getDefaultOptionsForModel(favorite),
      };
    }
  }
  for (const provider of providers) {
    const first = provider.models[0];
    if (first) {
      return {
        provider: provider.driverKind,
        instanceId: provider.providerInstanceId,
        model: first.id,
        options: getDefaultOptionsForModel(first),
      };
    }
  }
  return null;
}

function humanizeToken(raw: string): string {
  const spaced = raw
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim();
  if (!spaced) return raw;
  return spaced
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function formatOptionLabel(optionId: string): string {
  return OPTION_LABELS[optionId] ?? humanizeToken(optionId);
}

function formatOptionValue(val: T3ModelOptionValue): string {
  if (typeof val === "boolean") {
    return val ? "On" : "Off";
  }
  const exact = VALUE_LABELS[val.toLowerCase()];
  if (exact) return exact;
  return humanizeToken(val);
}

function isBooleanOption(option: T3ModelOption): boolean {
  return option.values.length > 0 && option.values.every((v) => typeof v === "boolean");
}

function getProviderBadge(driverKind: string, displayName?: string): {
  readonly label: string;
  readonly color: string;
} {
  const key = driverKind.toLowerCase();
  if (key.includes("claude") || key.includes("anthropic")) {
    return { label: "Claude", color: "#f59e0b" };
  }
  if (key.includes("codex") || key.includes("openai") || key.includes("gpt")) {
    return { label: "Codex", color: "#34d399" };
  }
  if (key.includes("gemini") || key.includes("google") || key.includes("antigravity")) {
    return { label: "Gemini", color: "#60a5fa" };
  }
  if (key.includes("cursor")) {
    return { label: "Cursor", color: "#a78bfa" };
  }
  if (key.includes("opencode")) {
    return { label: "OpenCode", color: "#fb7185" };
  }
  const fallback = displayName?.trim() || humanizeToken(driverKind);
  return {
    label: fallback.length > 10 ? fallback.slice(0, 10) : fallback,
    color: "#94a3b8",
  };
}

function renderOptionIcon(optionId: string) {
  const lower = optionId.toLowerCase();
  if (
    lower.includes("reason") ||
    lower.includes("effort") ||
    lower.includes("thought") ||
    lower.includes("think") ||
    lower === "variant"
  ) {
    return <Brain size={15} className="model-pill-icon" />;
  }
  if (lower.includes("fast")) {
    return <Zap size={15} className="model-pill-icon" />;
  }
  if (lower.includes("ultra")) {
    return <Sparkles size={15} className="model-pill-icon" />;
  }
  if (lower.includes("tier")) {
    return <Gauge size={15} className="model-pill-icon" />;
  }
  return <SlidersHorizontal size={15} className="model-pill-icon" />;
}

function resolveSelectionContext(
  providers: readonly T3ProviderDescriptor[],
  selection: T3ModelSelection | null,
): {
  readonly provider: T3ProviderDescriptor | null;
  readonly model: T3ModelDescriptor | null;
} {
  if (!selection) {
    return { provider: null, model: null };
  }
  if (selection.instanceId) {
    const byInstance = providers.find((p) => p.providerInstanceId === selection.instanceId);
    if (byInstance) {
      const model = byInstance.models.find((m) => m.id === selection.model) ?? null;
      return { provider: byInstance, model };
    }
  }
  if (selection.provider) {
    const matchingProviders = providers.filter(
      (p) => p.driverKind.toLowerCase() === selection.provider!.toLowerCase(),
    );
    for (const p of matchingProviders) {
      const model = p.models.find((m) => m.id === selection.model);
      if (model) {
        return { provider: p, model };
      }
    }
    if (matchingProviders[0]) {
      return { provider: matchingProviders[0], model: null };
    }
  }
  for (const p of providers) {
    const model = p.models.find((m) => m.id === selection.model);
    if (model) {
      return { provider: p, model };
    }
  }
  return { provider: null, model: null };
}

function formatModelDisplayName(id: string, label?: string): string {
  if (label && label.trim().length > 0) {
    return label.trim();
  }
  const bare = id.includes("/") ? id.slice(id.lastIndexOf("/") + 1) : id;
  return bare
    .replace(/[-_]+/g, " ")
    .replace(/\b(gpt|o\d|ai|pro|mini|nano|max|xl|v\d+(?:\.\d+)?)\b/gi, (m) => m.toUpperCase())
    .replace(/\b([a-z])([a-z]*)/g, (_, first: string, rest: string) => `${first.toUpperCase()}${rest}`);
}

export const ModelSelectorBar = memo(function ModelSelectorBar(props: ModelSelectorBarProps) {
  const {
    providers,
    selection,
    runtimeMode,
    interactionMode,
    canEditModes,
    disabled = false,
    onChangeSelection,
    onChangeRuntimeMode,
    onChangeInteractionMode,
  } = props;

  const [openMenu, setOpenMenu] = useState<OpenMenu>(null);
  const [search, setSearch] = useState("");
  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (openMenu === null) return;
    const onPointerDown = (e: PointerEvent) => {
      const container = barRef.current;
      if (container && e.target instanceof Node && !container.contains(e.target)) {
        setOpenMenu(null);
        setSearch("");
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenMenu(null);
        setSearch("");
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [openMenu]);

  useEffect(() => {
    if (disabled && openMenu !== null) {
      setOpenMenu(null);
      setSearch("");
    }
  }, [disabled, openMenu]);

  const { provider: resolvedProvider, model: resolvedModel } = useMemo(
    () => resolveSelectionContext(providers, selection),
    [providers, selection],
  );

  const totalModels = useMemo(
    () => providers.reduce((acc, p) => acc + p.models.length, 0),
    [providers],
  );

  const filteredGroups = useMemo(() => {
    const query = search.trim().toLowerCase();
    const groups: {
      readonly provider: T3ProviderDescriptor;
      readonly models: readonly T3ModelDescriptor[];
    }[] = [];

    for (const provider of providers) {
      const providerMatches =
        query.length > 0 &&
        (provider.displayName.toLowerCase().includes(query) ||
          provider.driverKind.toLowerCase().includes(query));

      const matched = provider.models.filter((model) => {
        if (query.length === 0 || providerMatches) return true;
        return (
          model.id.toLowerCase().includes(query) ||
          (model.label?.toLowerCase().includes(query) ?? false)
        );
      });

      if (matched.length === 0) continue;

      const sorted = [...matched].sort((a, b) => {
        const aFav = a.favorite ? 1 : 0;
        const bFav = b.favorite ? 1 : 0;
        return bFav - aFav;
      });
      groups.push({ provider, models: sorted });
    }
    return groups;
  }, [providers, search]);

  const allowedRuntimeModes = useMemo<readonly T3RuntimeMode[]>(() => {
    if (resolvedProvider?.runtimeModes && resolvedProvider.runtimeModes.length > 0) {
      return resolvedProvider.runtimeModes;
    }
    return ALL_RUNTIME_MODES;
  }, [resolvedProvider]);

  const badge = useMemo(() => {
    if (resolvedProvider) {
      return getProviderBadge(resolvedProvider.driverKind, resolvedProvider.displayName);
    }
    if (selection?.provider) {
      return getProviderBadge(selection.provider);
    }
    return null;
  }, [resolvedProvider, selection?.provider]);

  const modelLabel = resolvedModel
    ? formatModelDisplayName(resolvedModel.id, resolvedModel.label)
    : selection?.model
      ? formatModelDisplayName(selection.model)
      : "Default model";
  const modelOptions = (resolvedModel?.options ?? []).filter(
    (opt) => isBooleanOption(opt) || opt.values.length > 1,
  );

  const handleSelectModel = (provider: T3ProviderDescriptor, model: T3ModelDescriptor) => {
    onChangeSelection({
      provider: provider.driverKind,
      instanceId: provider.providerInstanceId,
      model: model.id,
      options: getDefaultOptionsForModel(model),
    });
    setOpenMenu(null);
    setSearch("");
  };

  const handleUpdateOption = (optionId: string, value: T3ModelOptionValue) => {
    if (!selection) return;
    const nextOptions: Record<string, T3ModelOptionValue> = {
      ...(selection.options ?? {}),
      [optionId]: value,
    };
    onChangeSelection({
      ...selection,
      options: nextOptions,
    });
  };

  const runtimeMeta = RUNTIME_MODE_META[runtimeMode];
  const interactionMeta = INTERACTION_MODE_META[interactionMode];
  const canPickModel = !disabled && totalModels > 0;
  const canEditInteraction = canEditModes && !disabled && Boolean(onChangeInteractionMode);
  const canEditRuntime = canEditModes && !disabled && Boolean(onChangeRuntimeMode);

  return (
    <div className="model-bar" ref={barRef}>
      <button
        type="button"
        className={`model-pill is-primary ${openMenu === "model" ? "is-open" : ""}`}
        disabled={!canPickModel}
        onClick={() => {
          setOpenMenu((curr) => (curr === "model" ? null : "model"));
          setSearch("");
        }}
        title={
          canPickModel
            ? `Model: ${modelLabel}`
            : selection
              ? `Model: ${modelLabel}`
              : "No models reported by host"
        }
      >
        <ProviderLogo
          provider={resolvedProvider?.driverKind ?? selection?.provider ?? selection?.model ?? null}
          size={16}
          className="model-pill-brand-logo"
        />
        <span className="model-pill-label">{modelLabel}</span>
        {canPickModel && <ChevronDown size={15} className="model-pill-chevron" />}
      </button>

      {openMenu === "model" && (
        <div className="model-popover" role="listbox" aria-label="Select model">
          <div className="model-popover-search">
            <Search size={16} style={{ color: "var(--text-subtle)", flexShrink: 0 }} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search models…"
              autoFocus
            />
          </div>
          <div className="model-popover-list">
            {filteredGroups.map(({ provider, models }) => {
              const groupBadge = getProviderBadge(provider.driverKind, provider.displayName);
              return (
                <div key={provider.providerInstanceId} className="model-group">
                  <div className="model-group-header">
                    <ProviderLogo
                      provider={provider.driverKind || provider.displayName}
                      size={15}
                    />
                    <span>{provider.displayName}</span>
                  </div>
                  {models.map((model) => {
                    const isSelected =
                      selection?.model === model.id &&
                      (!selection.instanceId ||
                        selection.instanceId === provider.providerInstanceId) &&
                      (!selection.provider ||
                        selection.provider.toLowerCase() === provider.driverKind.toLowerCase());
                    return (
                      <button
                        key={`${provider.providerInstanceId}:${model.id}`}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        className={`model-option-row ${isSelected ? "is-selected" : ""}`}
                        onClick={() => handleSelectModel(provider, model)}
                      >
                        <span className="model-option-main">
                          {model.favorite && (
                            <Star
                              size={15}
                              className="model-star"
                              fill="currentColor"
                            />
                          )}
                          <span className="model-option-copy">
                            <span className="model-option-title">
                              {formatModelDisplayName(model.id, model.label)}
                            </span>
                          </span>
                        </span>
                        {isSelected && <Check size={16} className="model-option-check" />}
                      </button>
                    );
                  })}
                </div>
              );
            })}
            {filteredGroups.length === 0 && (
              <div className="model-popover-empty">No matching models</div>
            )}
          </div>
        </div>
      )}

      {modelOptions.map((option) => {
        const rawVal =
          selection?.options?.[option.id] ?? option.default ?? option.values[0];
        if (rawVal === undefined) return null;

        if (isBooleanOption(option)) {
          const active = rawVal === true;
          const label = formatOptionLabel(option.id);
          return (
            <button
              key={option.id}
              type="button"
              className={`model-pill is-toggle ${active ? "is-on" : ""}`}
              disabled={disabled || !selection}
              aria-pressed={active}
              onClick={() => handleUpdateOption(option.id, !active)}
              title={`${label}: ${active ? "On" : "Off"}`}
            >
              {renderOptionIcon(option.id)}
              <span>{label}</span>
            </button>
          );
        }

        const menuKey: OpenMenu = `opt:${option.id}`;
        const isOpen = openMenu === menuKey;
        const optLabel = formatOptionLabel(option.id);
        return (
          <div key={option.id} className="model-pill-anchor">
            <button
              type="button"
              className={`model-pill ${isOpen ? "is-open" : ""}`}
              disabled={disabled || !selection}
              onClick={() => setOpenMenu((curr) => (curr === menuKey ? null : menuKey))}
              title={`${optLabel}: ${formatOptionValue(rawVal)}`}
            >
              {renderOptionIcon(option.id)}
              <span>{formatOptionValue(rawVal)}</span>
              <ChevronDown size={14} className="model-pill-chevron" />
            </button>

            {isOpen && (
              <div className="model-mini-popover" role="menu" aria-label={optLabel}>
                <div className="model-mini-head">{optLabel}</div>
                {option.values.map((val) => {
                  const selected = val === rawVal;
                  return (
                    <button
                      key={String(val)}
                      type="button"
                      role="menuitemradio"
                      aria-checked={selected}
                      className={`model-mini-item ${selected ? "is-selected" : ""}`}
                      onClick={() => {
                        handleUpdateOption(option.id, val);
                        setOpenMenu(null);
                      }}
                    >
                      <span>{formatOptionValue(val)}</span>
                      {selected && <Check size={16} className="model-option-check" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}

      <div className="model-bar-modes">
        {canEditInteraction ? (
          <div className="model-pill-anchor">
            <button
              type="button"
              className={`model-pill ${interactionMode === "plan" ? "is-plan" : ""} ${openMenu === "interaction" ? "is-open" : ""}`}
              onClick={() =>
                setOpenMenu((curr) => (curr === "interaction" ? null : "interaction"))
              }
              title={`Mode: ${interactionMeta.label}`}
            >
              <Compass size={15} className="model-pill-icon" />
              <span>{interactionMeta.label}</span>
              <ChevronDown size={14} className="model-pill-chevron" />
            </button>
            {openMenu === "interaction" && (
              <div className="model-mini-popover is-right" role="menu" aria-label="Interaction mode">
                <div className="model-mini-head">Interaction</div>
                {(["default", "plan"] as const).map((mode) => {
                  const meta = INTERACTION_MODE_META[mode];
                  const selected = mode === interactionMode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      role="menuitemradio"
                      aria-checked={selected}
                      className={`model-mini-item ${selected ? "is-selected" : ""}`}
                      onClick={() => {
                        onChangeInteractionMode?.(mode);
                        setOpenMenu(null);
                      }}
                    >
                      <span className="model-mini-copy">
                        <span className="model-mini-label">{meta.label}</span>
                        <span className="model-mini-desc">{meta.description}</span>
                      </span>
                      {selected && <Check size={16} className="model-option-check" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <span
            className={`model-pill is-readonly ${interactionMode === "plan" ? "is-plan" : ""}`}
            title="Thread permission mode (set when creating room)"
          >
            <Compass size={15} className="model-pill-icon" />
            <span>{interactionMeta.label}</span>
          </span>
        )}

        {canEditRuntime ? (
          <div className="model-pill-anchor">
            <button
              type="button"
              className={`model-pill ${openMenu === "runtime" ? "is-open" : ""}`}
              onClick={() => setOpenMenu((curr) => (curr === "runtime" ? null : "runtime"))}
              title={`Permissions: ${runtimeMeta.label}`}
            >
              <Shield size={15} style={{ color: runtimeMeta.tone, flexShrink: 0 }} />
              <span>{runtimeMeta.label}</span>
              <ChevronDown size={14} className="model-pill-chevron" />
            </button>
            {openMenu === "runtime" && (
              <div className="model-mini-popover is-right" role="menu" aria-label="Permissions">
                <div className="model-mini-head">Permissions</div>
                {allowedRuntimeModes.map((mode) => {
                  const meta = RUNTIME_MODE_META[mode];
                  const selected = mode === runtimeMode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      role="menuitemradio"
                      aria-checked={selected}
                      className={`model-mini-item ${selected ? "is-selected" : ""}`}
                      onClick={() => {
                        onChangeRuntimeMode?.(mode);
                        setOpenMenu(null);
                      }}
                    >
                      <span className="model-mini-copy">
                        <span className="model-mini-label">
                          <span
                            className="model-provider-dot"
                            style={{ background: meta.tone }}
                          />
                          <span>{meta.label}</span>
                        </span>
                        <span className="model-mini-desc">{meta.description}</span>
                      </span>
                      {selected && <Check size={16} className="model-option-check" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <span
            className="model-pill is-readonly"
            title="Thread permission mode (set when creating room)"
          >
            <Shield size={15} style={{ color: runtimeMeta.tone, flexShrink: 0 }} />
            <span>{runtimeMeta.label}</span>
          </span>
        )}
      </div>
    </div>
  );
});
