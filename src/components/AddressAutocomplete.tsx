"use client";

import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { TextInput } from "@/components/form";
import { MapPinIcon } from "@/components/icons";
import { cx } from "@/lib/format";

export function AddressAutocomplete({
  id,
  value,
  onChange,
  placeholder,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const boxRef = useRef<HTMLDivElement>(null);
  const justPicked = useRef(false);

  // Debounced lookup as the user types.
  useEffect(() => {
    if (justPicked.current) {
      justPicked.current = false;
      return;
    }
    if (value.trim().length < 3) {
      setSuggestions([]);
      setOpen(false);
      return;
    }
    const timer = setTimeout(() => {
      void (async () => {
        try {
          const res = await fetch(
            `/api/geo/autocomplete?q=${encodeURIComponent(value)}`,
            { cache: "no-store" },
          );
          if (!res.ok) return;
          const data = (await res.json()) as { suggestions: string[] };
          setSuggestions(data.suggestions);
          setActive(-1);
          setOpen(data.suggestions.length > 0);
        } catch {
          // ignore — autocomplete is a convenience, typing still works
        }
      })();
    }, 280);
    return () => clearTimeout(timer);
  }, [value]);

  // Close the dropdown on an outside click.
  useEffect(() => {
    function onDocMouseDown(e: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onDocMouseDown);
    return () => document.removeEventListener("mousedown", onDocMouseDown);
  }, []);

  function pick(suggestion: string) {
    justPicked.current = true;
    onChange(suggestion);
    setSuggestions([]);
    setOpen(false);
    setActive(-1);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (!open || suggestions.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, suggestions.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter") {
      const choice = suggestions[active];
      if (choice) {
        e.preventDefault();
        pick(choice);
      }
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  return (
    <div ref={boxRef} className="relative">
      <TextInput
        id={id}
        value={value}
        placeholder={placeholder}
        autoComplete="off"
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => {
          if (suggestions.length > 0) setOpen(true);
        }}
        onKeyDown={onKeyDown}
      />
      {open && suggestions.length > 0 && (
        <ul className="absolute left-0 right-0 z-20 mt-1 max-h-64 overflow-auto rounded-xl border border-line-strong bg-surface py-1 shadow-[0_14px_40px_-12px_rgba(16,48,44,0.4)]">
          {suggestions.map((s, i) => (
            <li key={s}>
              <button
                type="button"
                onClick={() => pick(s)}
                onMouseEnter={() => setActive(i)}
                className={cx(
                  "flex w-full cursor-pointer items-start gap-2 px-3 py-2.5 text-left text-sm transition-colors",
                  i === active ? "bg-brand-50 text-brand-700" : "text-ink",
                )}
              >
                <MapPinIcon className="mt-0.5 h-4 w-4 shrink-0 text-ink-faint" />
                <span>{s}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
