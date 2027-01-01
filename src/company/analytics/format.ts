const indianNumber = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });

export function formatInr(paise: number): string {
  const rupees = Math.abs(paise) / 100;
  const prefix = paise < 0 ? "-₹" : "₹";
  if (rupees >= 10_000_000) return `${prefix}${indianNumber.format(rupees / 10_000_000)} crore`;
  if (rupees >= 100_000) return `${prefix}${indianNumber.format(rupees / 100_000)} lakh`;
  return prefix + indianNumber.format(rupees);
}
