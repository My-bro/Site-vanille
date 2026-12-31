"use client";

import { useState } from "react";
import { formatPrice, formatShortDate } from "@/lib/format";
import { cn } from "@/lib/utils";

type Day = { day: string; total: number; orders: number };

/** Une barre par jour. Toucher ou survoler une barre affiche son détail. */
export function SalesChart({ days }: { days: Day[] }) {
  const [selected, setSelected] = useState(days.length - 1);
  const max = Math.max(...days.map((day) => day.total), 1);
  const current = days[selected];
  return (
    <div>
      <p aria-live="polite">
        <span className="text-3xl font-semibold tabular-nums">{formatPrice(current.total)}</span>
        <span className="ml-2 text-muted-foreground">{formatShortDate(`${current.day}T12:00:00Z`)}, {current.orders} commande{current.orders > 1 ? "s" : ""}</span>
      </p>
      <div className="mt-4 flex h-36 border-b">
        {days.map((day, index) => (
          <button key={day.day} data-chart type="button" onClick={() => setSelected(index)} onMouseEnter={() => setSelected(index)} onFocus={() => setSelected(index)}
            aria-label={`${formatShortDate(`${day.day}T12:00:00Z`)} : ${formatPrice(day.total)}`} className="flex h-full flex-1 items-end px-[2px]">
            <span className={cn("block w-full rounded-t-[4px]", index === selected ? "bg-foreground" : "bg-[#c79c7a]")} style={{ height: day.total ? `${Math.max(3, (day.total / max) * 100)}%` : 0 }} />
          </button>
        ))}
      </div>
      <p className="mt-1.5 flex justify-between text-sm text-muted-foreground"><span>{formatShortDate(`${days[0].day}T12:00:00Z`)}</span><span>Aujourd&apos;hui</span></p>
    </div>
  );
}
