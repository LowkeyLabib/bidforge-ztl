/** Hypothetical launch model. The table, chart and text all read from here. */
export const revenue = (avg: number, price: number) => avg * price * 12;
const INPUT: [string, number, number][] = [['Dhaka', 100, 100], ['Bangladesh nationwide', 700, 150], ['South Asia', 3000, 250], ['UK, Gulf and North America', 9000, 400], ['Global', 19000, 600]];
export const MARKET = INPUT.map(([geo, closing, price], i) => { const opening = i ? INPUT[i - 1][1] : 0; const avg = (opening + closing) / 2; return { year: i + 1, geo, opening, closing, avg, price, revenue: revenue(avg, price), gross: Math.round(closing - 0.9 * opening) }; });
export const Y5 = { ...MARKET[4], mix: [{ plan: 'Starter', n: 7000, price: 100 }, { plan: 'Team', n: 5600, price: 750 }, { plan: 'Enterprise', n: 1400, price: 2500 }] };
