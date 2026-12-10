import type { Prisma } from "@prisma/client";

/**
 * Generates a unique, human-readable sequential invoice number
 * inside the active database transaction, e.g. INV-20261202-0001.
 */
export async function generateInvoiceNumber(
  tx: Prisma.TransactionClient
): Promise<string> {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  const prefix = `INV-${year}${month}${day}-`;

  const lastSaleToday = await tx.sale.findFirst({
    where: {
      invoiceNumber: {
        startsWith: prefix,
      },
    },
    orderBy: {
      invoiceNumber: "desc",
    },
    select: {
      invoiceNumber: true,
    },
  });

  let nextNumber = 1;
  if (lastSaleToday) {
    const suffix = lastSaleToday.invoiceNumber.slice(prefix.length);
    const parsed = Number.parseInt(suffix, 10);
    if (!Number.isNaN(parsed)) {
      nextNumber = parsed + 1;
    }
  }

  return `${prefix}${String(nextNumber).padStart(4, "0")}`;
}
