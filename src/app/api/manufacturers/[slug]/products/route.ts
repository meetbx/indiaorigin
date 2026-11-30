import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const url = new URL(req.url);
    const page = Math.max(1, Number(url.searchParams.get("page") || 1));
    const limit = Math.min(24, Math.max(1, Number(url.searchParams.get("limit") || 6)));
    const manufacturer = await prisma.manufacturer.findUnique({
      where: { slug }, select: { id: true },
    });
    if (!manufacturer) return NextResponse.json({ error: "Manufacturer not found." }, { status: 404 });

    const where = { manufacturerId: manufacturer.id, isPublished: true };
    const [products, total] = await Promise.all([
      prisma.product.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * limit,
        take: limit,
        include: { category: true },
      }),
      prisma.product.count({ where }),
    ]);
    return NextResponse.json({ products, total, page, hasMore: page * limit < total }, {
      headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" },
    });
  } catch (error) {
    console.error("Failed to load manufacturer products:", error);
    return NextResponse.json({ error: "Failed to load products." }, { status: 500 });
  }
}
