import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const { searchParams } = new URL(req.url);
  const type = searchParams.get("type"); // "products" | "reviews"
  const skip = Math.max(0, Number(searchParams.get("skip")) || 0);
  const take = Math.min(24, Math.max(1, Number(searchParams.get("take")) || 6));

  const manufacturer = await prisma.manufacturer.findUnique({
    where: { slug },
    select: { id: true },
  });

  if (!manufacturer) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  if (type === "products") {
    const [items, total] = await Promise.all([
      prisma.product.findMany({
        where: { manufacturerId: manufacturer.id, isPublished: true },
        skip,
        take,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          slug: true,
          name: true,
          minPrice: true,
          maxPrice: true,
          moq: true,
          unit: true,
          images: true,
          category: { select: { name: true } },
        },
      }),
      prisma.product.count({
        where: { manufacturerId: manufacturer.id, isPublished: true },
      }),
    ]);

    return NextResponse.json(
      { items, total, hasMore: skip + items.length < total },
      {
        headers: {
          "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
        },
      }
    );
  }

  if (type === "reviews") {
    const [rawItems, total] = await Promise.all([
      prisma.manufacturerReview.findMany({
        where: { manufacturerId: manufacturer.id },
        skip,
        take,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          rating: true,
          comment: true,
          createdAt: true,
          user: {
            select: { id: true, name: true, image: true },
          },
        },
      }),
      prisma.manufacturerReview.count({
        where: { manufacturerId: manufacturer.id },
      }),
    ]);

    const items = rawItems.map((r) => ({ ...r, buyer: r.user }));

    return NextResponse.json(
      { items, total, hasMore: skip + items.length < total },
      {
        headers: {
          "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
        },
      }
    );
  }

  return NextResponse.json({ error: "Invalid type" }, { status: 400 });
}