"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";

type Props = { label: string; unit: string; max: number; onAdd: (amount: number) => void };

/** Type an amount and add it. A minus corrects a mistake. */
export function AddForm({ label, unit, max, onAdd }: Props) {
  const [text, setText] = useState("");
  return (
    <form
      className="flex gap-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        const n = Math.round(Number(text));
        if (n) onAdd(n);
        setText("");
      }}
    >
      <input className="field" type="number" min={-max} max={max} step="1" placeholder={unit} aria-label={label} title="Use a minus to correct a mistake" value={text} onChange={(e) => setText(e.target.value)} />
      <Button type="submit" className="px-3.5!">
        Add
      </Button>
    </form>
  );
}
