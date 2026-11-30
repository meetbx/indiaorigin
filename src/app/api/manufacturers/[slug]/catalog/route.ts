import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

const PAGE_LIMITS = {
  products: 6,
  reviews: 5,
} as const;

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type");

    if (type !== "products" && type !== "reviews") {
      return NextResponse.json({ error: "Invalid catalog type" }, { status: 400 });
    }

    const rawPage = Number.parseInt(searchParams.get("page") ?? "1", 10);
    const rawLimit = Number.parseInt(searchParams.get("limit") ?? String(PAGE_LIMITS[type]), 10);
    const page = Number.isFinite(rawPage) ? Math.max(1, rawPage) : 1;
    const limit = Math.min(PAGE_LIMITS[type], Math.max(1, Number.isFinite(rawLimit) ? rawLimit : PAGE_LIMITS[type]));
    const skip = (page - 1) * limit;

    const manufacturer = await prisma.manufacturer.findUnique({
      where: { slug },
      select: { id: true },
    });

    if (!manufacturer) {
      return NextResponse.json({ error: "Manufacturer not found" }, { status: 404 });
    }

    if (type === "products") {
      const [items, total] = await Promise.all([
        prisma.product.findMany({
          where: { manufacturerId: manufacturer.id, isPublished: true },
          skip,
          take: limit,
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          include: { category: true },
        }),
        prisma.product.count({
          where: { manufacturerId: manufacturer.id, isPublished: true },
        }),
      ]);

      return NextResponse.json(
        { items, total, page, hasMore: skip + items.length < total },
        { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } }
      );
    }

    const [items, total] = await Promise.all([
      prisma.manufacturerReview.findMany({
        where: { manufacturerId: manufacturer.id },
        skip,
        take: limit,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        include: {
          user: {
            select: { id: true, name: true, image: true },
          },
        },
      }),
      prisma.manufacturerReview.count({
        where: { manufacturerId: manufacturer.id },
      }),
    ]);

    return NextResponse.json(
      {
        items: items.map((review) => ({ ...review, buyer: review.user })),
        total,
        page,
        hasMore: skip + items.length < total,
      },
      { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } }
    );
  } catch (error) {
    console.error("Failed to load manufacturer catalog page:", error);
    return NextResponse.json({ error: "Failed to load manufacturer catalog" }, { status: 500 });
  }
}
