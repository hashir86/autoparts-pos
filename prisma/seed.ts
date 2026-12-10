import { PrismaClient, StockMovementType, UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const SAMPLE_AUTO_PARTS = [
  {
    name: "Front Ceramic Brake Pads Set",
    sku: "BRK-PAD-001",
    barcode: "8901001000011",
    partNumber: "BP-CER-4420",
    brand: "Brembo",
    category: "Brakes",
    costPrice: 32.0,
    sellingPrice: 54.99,
    stockQuantity: 24,
    minStockLevel: 6,
  },
  {
    name: "Ventilated Front Brake Rotor (Pair)",
    sku: "BRK-ROT-002",
    barcode: "8901001000028",
    partNumber: "BR-312MM-V2",
    brand: "Bosch",
    category: "Brakes",
    costPrice: 68.5,
    sellingPrice: 112.0,
    stockQuantity: 10,
    minStockLevel: 4,
  },
  {
    name: "Spin-On Engine Oil Filter",
    sku: "FLT-OIL-003",
    barcode: "8901001000035",
    partNumber: "OF-90915-YZZ",
    brand: "Denso",
    category: "Filters",
    costPrice: 5.2,
    sellingPrice: 11.5,
    stockQuantity: 45,
    minStockLevel: 12,
  },
  {
    name: "High-Flow Engine Air Filter",
    sku: "FLT-AIR-004",
    barcode: "8901001000042",
    partNumber: "AF-17801-21050",
    brand: "Mann-Filter",
    category: "Filters",
    costPrice: 9.8,
    sellingPrice: 19.99,
    stockQuantity: 18,
    minStockLevel: 8,
  },
  {
    name: "Activated Carbon Cabin Air Filter",
    sku: "FLT-CAB-005",
    barcode: "8901001000059",
    partNumber: "CF-87139-YZZ20",
    brand: "Bosch",
    category: "Filters",
    costPrice: 8.5,
    sellingPrice: 17.5,
    stockQuantity: 4,
    minStockLevel: 6,
  },
  {
    name: "Iridium IX Spark Plug (Single)",
    sku: "IGN-SPK-006",
    barcode: "8901001000066",
    partNumber: "BKR6EIX-11",
    brand: "NGK",
    category: "Ignition",
    costPrice: 6.4,
    sellingPrice: 13.99,
    stockQuantity: 60,
    minStockLevel: 16,
  },
  {
    name: "Direct Ignition Coil Pack",
    sku: "IGN-COIL-007",
    barcode: "8901001000073",
    partNumber: "UF-596-DEN",
    brand: "Denso",
    category: "Ignition",
    costPrice: 29.0,
    sellingPrice: 52.0,
    stockQuantity: 3,
    minStockLevel: 5,
  },
  {
    name: "Full Synthetic 5W-30 Motor Oil (4L)",
    sku: "OIL-5W30-008",
    barcode: "8901001000080",
    partNumber: "MOB1-5W30-4L",
    brand: "Mobil 1",
    category: "Fluids & Oils",
    costPrice: 24.0,
    sellingPrice: 39.5,
    stockQuantity: 30,
    minStockLevel: 10,
  },
  {
    name: "12V 60Ah Maintenance-Free Car Battery",
    sku: "ELC-BAT-009",
    barcode: "8901001000097",
    partNumber: "VRT-D24-60AH",
    brand: "Varta",
    category: "Electrical",
    costPrice: 78.0,
    sellingPrice: 129.0,
    stockQuantity: 7,
    minStockLevel: 4,
  },
  {
    name: "Serpentine Drive Belt (6-Rib)",
    sku: "ENG-BLT-010",
    barcode: "8901001000103",
    partNumber: "6PK1880-GT",
    brand: "Gates",
    category: "Engine & Belts",
    costPrice: 14.5,
    sellingPrice: 28.0,
    stockQuantity: 2,
    minStockLevel: 5,
  },
  {
    name: "Gas-Charged Rear Shock Absorber",
    sku: "SUS-SHK-011",
    barcode: "8901001000110",
    partNumber: "KYB-344459",
    brand: "KYB",
    category: "Suspension",
    costPrice: 38.0,
    sellingPrice: 67.5,
    stockQuantity: 12,
    minStockLevel: 4,
  },
  {
    name: "H11 LED Headlight Bulb Pair (6000K)",
    sku: "LGT-H11-012",
    barcode: "8901001000127",
    partNumber: "OSR-H11-LED6K",
    brand: "Osram",
    category: "Lighting",
    costPrice: 22.0,
    sellingPrice: 44.0,
    stockQuantity: 15,
    minStockLevel: 5,
  },
];

async function main() {
  const adminEmail = process.env.SEED_ADMIN_EMAIL;
  const adminName = process.env.SEED_ADMIN_NAME || "Shop Administrator";
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;

  const receptionistEmail = process.env.SEED_RECEPTIONIST_EMAIL;
  const receptionistName =
    process.env.SEED_RECEPTIONIST_NAME || "Front Desk Receptionist";
  const receptionistPassword = process.env.SEED_RECEPTIONIST_PASSWORD;

  if (
    !adminEmail ||
    !adminPassword ||
    !receptionistEmail ||
    !receptionistPassword
  ) {
    throw new Error(
      "Missing seed credentials in .env. Please set SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD, SEED_RECEPTIONIST_EMAIL, and SEED_RECEPTIONIST_PASSWORD before running npm run db:seed."
    );
  }

  console.log("Seeding users...");
  const adminHash = await bcrypt.hash(adminPassword, 10);
  const receptionistHash = await bcrypt.hash(receptionistPassword, 10);

  const admin = await prisma.user.upsert({
    where: { email: adminEmail.toLowerCase() },
    update: {
      name: adminName,
      passwordHash: adminHash,
      role: UserRole.ADMIN,
      isActive: true,
    },
    create: {
      email: adminEmail.toLowerCase(),
      name: adminName,
      passwordHash: adminHash,
      role: UserRole.ADMIN,
      isActive: true,
    },
  });

  await prisma.user.upsert({
    where: { email: receptionistEmail.toLowerCase() },
    update: {
      name: receptionistName,
      passwordHash: receptionistHash,
      role: UserRole.RECEPTIONIST,
      isActive: true,
    },
    create: {
      email: receptionistEmail.toLowerCase(),
      name: receptionistName,
      passwordHash: receptionistHash,
      role: UserRole.RECEPTIONIST,
      isActive: true,
    },
  });

  console.log("Seeding sample automotive spare parts...");
  for (const part of SAMPLE_AUTO_PARTS) {
    const existing = await prisma.product.findUnique({
      where: { sku: part.sku },
    });

    if (!existing) {
      const created = await prisma.product.create({
        data: part,
      });

      await prisma.stockMovement.create({
        data: {
          productId: created.id,
          userId: admin.id,
          type: StockMovementType.INITIAL,
          quantityChange: part.stockQuantity,
          previousStock: 0,
          newStock: part.stockQuantity,
          reason: "Initial inventory seed",
        },
      });
    }
  }

  const productCount = await prisma.product.count();
  console.log(
    `Seed complete: users ready (${adminEmail}, ${receptionistEmail}) and ${productCount} spare parts in inventory.`
  );
}

main()
  .catch((error) => {
    console.error("Database seed failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
