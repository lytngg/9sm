"use client";

import { useEffect, useState } from "react";

// A deadline shown in the reader's own time zone, with how long is left.
export function When({ iso }: { iso: string }) {
  const [text, setText] = useState("");
  useEffect(() => {
    const tick = () => {
      const end = new Date(iso);
      const ms = end.getTime() - Date.now();
      const at = end.toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
      if (ms <= 0) return setText(`Closed ${at}`);
      const h = Math.floor(ms / 3600000);
      const left = h >= 48 ? `${Math.floor(h / 24)} days` : h >= 1 ? `${h} hr ${Math.floor((ms % 3600000) / 60000)} min` : `${Math.max(1, Math.floor(ms / 60000))} min`;
      setText(`${left} left, closes ${at}`);
    };
    tick();
    const t = setInterval(tick, 30000);
    return () => clearInterval(t);
  }, [iso]);
  return <span suppressHydrationWarning>{text}</span>;
}
