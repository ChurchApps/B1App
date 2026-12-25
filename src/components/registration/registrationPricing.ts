interface RegistrationOption {
  id: string;
  name: string;
  description?: string;
  price: number | null;
  remainingCapacity: number | null;
  sort?: number;
  active?: boolean;
}

export interface RegType extends RegistrationOption {
  depositAmount?: number | null;
  capacity: number | null;
  minAgeYears?: number | null;
  maxAgeYears?: number | null;
}

export interface RegSelection extends RegistrationOption {
  maxQuantity: number | null;
}

export interface AppliedCoupon {
  code: string;
  discountType: "percent" | "amount";
  value: number;
}

export const soldOut = (option: RegistrationOption) => option.remainingCapacity != null && option.remainingCapacity <= 0;

export function amountOf(value: number | string | null | undefined) {
  const amount = Number(value);
  return Number.isNaN(amount) ? 0 : amount;
}

export const roundAmount = (amount: number) => Math.round(amount * 100) / 100;

export const selectionChoices = (quantities: Record<string, number>) =>
  Object.entries(quantities)
    .filter(([, quantity]) => quantity > 0)
    .map(([selectionId, quantity]) => ({ selectionId, quantity }));

interface Order {
  types: RegType[];
  attendeeTypeIds: (string | undefined)[];
  selections: RegSelection[];
  quantities: Record<string, number>;
  coupon: AppliedCoupon | null;
}

export function registrationPricing({ types, attendeeTypeIds, selections, quantities, coupon }: Order) {
  const byId = new Map(types.map((type) => [type.id, type]));
  const counts = new Map<RegType, number>();
  const summaryLines: { label: string; amount: number }[] = [];
  let price = 0;
  let payable = 0;

  for (const id of attendeeTypeIds) {
    const type = id && byId.get(id);
    if (!type) continue;
    const cost = amountOf(type.price);
    const deposit = amountOf(type.depositAmount);
    price += cost;
    payable += deposit > 0 && deposit < cost ? deposit : cost;
    counts.set(type, (counts.get(type) || 0) + 1);
  }
  for (const [type, count] of counts) {
    summaryLines.push({ label: `${type.name} × ${count}`, amount: amountOf(type.price) * count });
  }
  for (const selection of selections) {
    const quantity = quantities[selection.id] || 0;
    if (quantity <= 0) continue;
    const amount = amountOf(selection.price) * quantity;
    price += amount;
    payable += amount;
    summaryLines.push({ label: `${selection.name} × ${quantity}`, amount });
  }

  const subtotal = roundAmount(price);
  let discountAmount = 0;
  if (coupon) {
    const discount = coupon.discountType === "percent" ? subtotal * coupon.value / 100 : Math.min(coupon.value, subtotal);
    discountAmount = roundAmount(discount);
  }
  const total = Math.max(0, roundAmount(subtotal - discountAmount));
  const dueNow = Math.min(total, roundAmount(payable));
  return { subtotal, discountAmount, total, dueNow, summaryLines };
}

let currencyFormat: { code: string; formatter: Intl.NumberFormat } | undefined;

export function formatMoney(value: number | undefined, currency?: string) {
  const amount = Number(value) || 0;
  const fallback = () => "$" + amount.toFixed(2);
  if (!currency) return fallback();
  try {
    const code = currency.toUpperCase();
    if (currencyFormat?.code !== code) {
      currencyFormat = { code, formatter: new Intl.NumberFormat("en-US", { style: "currency", currency: code, currencyDisplay: "narrowSymbol" }) };
    }
    return currencyFormat.formatter.format(amount);
  } catch {
    return fallback();
  }
}
