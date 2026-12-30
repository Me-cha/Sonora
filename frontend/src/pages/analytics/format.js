export const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
export const duration = (ms) => ms == null ? '—' : ms < 1000 ? `${number.format(ms)} ms` : `${number.format(ms / 1000)} s`;
