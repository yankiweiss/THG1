// api/utils/poolSplit.js
//
// Pure helpers for pool events. (The client has an identical copy in
// client/src/utils/poolSplit.js so the preview matches what the server saves.)

// Percentages of one investment must add up to 100 within this tolerance.
export const PERCENT_TOLERANCE = 0.01;

/**
 * Divide a pool amount among investors by their percentage, to the cent.
 * The cents left over after rounding go to the investors with the biggest
 * remainders, so the shares ALWAYS add up exactly to the pool amount.
 *
 * shares: [{ id, percentage }]  ->  [{ id, percentage, cents, amount }]
 */
export function splitByPercentage(totalAmount, shares) {
  const totalCents = Math.round(Number(totalAmount) * 100);
  const pctTotal = shares.reduce((a, s) => a + Number(s.percentage), 0);

  if (!shares.length || !(pctTotal > 0) || !Number.isFinite(totalCents)) {
    throw new Error("Cannot split: no investors or no percentages.");
  }

  const rows = shares.map((s, index) => {
    // divide by the actual total so a tiny rounding drift (99.9999) is harmless
    const exact = (totalCents * Number(s.percentage)) / pctTotal;
    const cents = Math.floor(exact + 1e-9);
    return { ...s, index, cents, remainder: exact - cents };
  });

  let left = totalCents - rows.reduce((a, r) => a + r.cents, 0);
  [...rows]
    .sort(
      (a, b) =>
        b.remainder - a.remainder ||
        Number(b.percentage) - Number(a.percentage) ||
        a.index - b.index,
    )
    .forEach((r) => {
      if (left > 0) {
        r.cents += 1;
        left -= 1;
      }
    });

  return rows.map((r) => ({
    ...r,
    amount: r.cents / 100,
  }));
}

const pad = (n) => String(n).padStart(2, "0");

/**
 * The calendar quarter BEFORE the one containing (year, monthIndex 0-11).
 * Returns { from: "YYYY-MM-DD", to: "YYYY-MM-DD", label: "Q3 2026" }.
 */
export function previousQuarterOf(year, monthIndex) {
  let q = Math.floor(monthIndex / 3) - 1;
  let y = year;
  if (q < 0) {
    q = 3;
    y -= 1;
  }
  const startMonth = q * 3; // 0-based
  const lastDay = new Date(Date.UTC(y, startMonth + 3, 0)).getUTCDate();
  return {
    from: `${y}-${pad(startMonth + 1)}-01`,
    to: `${y}-${pad(startMonth + 3)}-${pad(lastDay)}`,
    label: `Q${q + 1} ${y}`,
  };
}

// "YYYY-MM-DD" and a real calendar date
export function isDateString(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}
