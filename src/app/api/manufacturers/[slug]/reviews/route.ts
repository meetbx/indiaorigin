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
    const limit = Math.min(20, Math.max(1, Number(url.searchParams.get("limit") || 5)));
    const manufacturer = await prisma.manufacturer.findUnique({
      where: { slug }, select: { id: true },
    });
    if (!manufacturer) return NextResponse.json({ error: "Manufacturer not found." }, { status: 404 });

    const [reviews, total] = await Promise.all([
      prisma.manufacturerReview.findMany({
        where: { manufacturerId: manufacturer.id },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * limit,
        take: limit,
        include: { user: { select: { id: true, name: true, image: true } } },
      }),
      prisma.manufacturerReview.count({ where: { manufacturerId: manufacturer.id } }),
    ]);
    return NextResponse.json({
      reviews: reviews.map((review) => ({ ...review, buyer: review.user })),
      total, page, hasMore: page * limit < total,
    }, { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=120" } });
  } catch (error) {
    console.error("Failed to load manufacturer reviews:", error);
    return NextResponse.json({ error: "Failed to load reviews." }, { status: 500 });
  }
}

// Optional: uncomment if you want to attach logged-in NextAuth user
// import { getServerSession } from "next-auth";
// import { authOptions } from "@/lib/auth";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const body = await req.json();
    const rating = Number(body.rating);
    const comment = typeof body.comment === "string" ? body.comment.trim() : "";

    if (!rating || rating < 1 || rating > 5) {
      return NextResponse.json(
        { error: "Please select a valid star rating between 1 and 5." },
        { status: 400 }
      );
    }

    const manufacturer = await prisma.manufacturer.findUnique({
      where: { slug },
      select: { id: true },
    });

    if (!manufacturer) {
      return NextResponse.json(
        { error: "Manufacturer not found." },
        { status: 404 }
      );
    }

    // Optional: attach userId from NextAuth session if available
    // const session = await getServerSession(authOptions);
    // const userId = session?.user?.id || null;

    const newReview = await prisma.manufacturerReview.create({
      data: {
        manufacturerId: manufacturer.id,
        rating,
        comment: comment || null,
        // userId,
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            image: true,
          },
        },
      },
    });

    return NextResponse.json(
      {
        review: {
          ...newReview,
          buyer: newReview.user,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Failed to create manufacturer review:", error);
    return NextResponse.json(
      { error: "Failed to submit review. Please try again." },
      { status: 500 }
    );
  }
}