const base =
  "inline-flex items-center justify-center gap-1.5 rounded-lg font-medium whitespace-nowrap transition-colors select-none " +
  "data-disabled:cursor-not-allowed data-disabled:opacity-40 data-pending:cursor-progress";

export const secondaryButton =
  `${base} h-8 border border-line bg-surface px-3 text-sm text-ink hover:not-data-disabled:bg-raised`;

export const primaryButton =
  `${base} h-8 bg-ink px-3 text-sm text-canvas hover:not-data-disabled:opacity-85`;
