"use client";

// Opens the browser's print dialog, where "Save as PDF" gives a client-ready file.
export function PrintButton({ label }: { label: string }) {
  return (
    <button type="button" className="btn ghost sm noprint" onClick={() => window.print()}>
      {label}
    </button>
  );
}
