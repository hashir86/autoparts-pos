/**
 * Exact money calculations in integer cents to prevent floating-point rounding errors.
 */
export function dollarsToCents(amount: number): number {
  return Math.round(amount * 100);
}

export function centsToDollars(cents: number): number {
  return Number((cents / 100).toFixed(2));
}

export interface PricedSaleItem {
  productId: string;
  productName: string;
  productSku: string;
  quantity: number;
  unitPrice: number;
  costPrice: number;
  lineTotal: number;
}

export interface SaleTotals {
  subtotal: number;
  discountAmount: number;
  totalAmount: number;
  amountTendered: number | null;
  changeDue: number | null;
}

export function calculateSaleTotals(params: {
  items: Array<{
    productId: string;
    productName: string;
    productSku: string;
    quantity: number;
    unitPrice: number;
    costPrice: number;
  }>;
  discountAmount: number;
  amountTendered?: number | null;
}): { items: PricedSaleItem[]; totals: SaleTotals } {
  let subtotalCents = 0;

  const pricedItems: PricedSaleItem[] = params.items.map((item) => {
    const unitCents = dollarsToCents(item.unitPrice);
    const lineCents = unitCents * item.quantity;
    subtotalCents += lineCents;

    return {
      ...item,
      unitPrice: centsToDollars(unitCents),
      costPrice: centsToDollars(dollarsToCents(item.costPrice)),
      lineTotal: centsToDollars(lineCents),
    };
  });

  const discountCents = dollarsToCents(params.discountAmount);
  if (discountCents < 0) {
    throw new Error("Discount cannot be negative.");
  }
  if (discountCents > subtotalCents) {
    throw new Error("Discount cannot exceed the subtotal.");
  }

  const totalCents = subtotalCents - discountCents;

  let amountTendered: number | null = null;
  let changeDue: number | null = null;

  if (
    params.amountTendered !== undefined &&
    params.amountTendered !== null &&
    !Number.isNaN(params.amountTendered)
  ) {
    const tenderedCents = dollarsToCents(params.amountTendered);
    if (tenderedCents < totalCents) {
      throw new Error("Amount tendered is less than the total amount due.");
    }
    amountTendered = centsToDollars(tenderedCents);
    changeDue = centsToDollars(tenderedCents - totalCents);
  }

  return {
    items: pricedItems,
    totals: {
      subtotal: centsToDollars(subtotalCents),
      discountAmount: centsToDollars(discountCents),
      totalAmount: centsToDollars(totalCents),
      amountTendered,
      changeDue,
    },
  };
}
