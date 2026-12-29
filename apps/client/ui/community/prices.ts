export function salePrices(prices: number[]) {
  const peak = Math.max(1, ...prices);
  const average = prices.length ? Math.round(prices.reduce((a, b) => a + b) / prices.length) : 0;
  return {
    high: prices.length ? peak : 0,
    average,
    low: prices.length ? Math.min(...prices) : 0,
    height: (price: number) => Math.max(1, (100 * price) / peak) + '%',
  };
}
