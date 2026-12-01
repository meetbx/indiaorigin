
// src/app/manufacturers/[slug]/page.tsx

import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import ManufacturerProfileClient from "./ManufacturerProfileClient";

const SITE_URL = "https://www.theindiaorigin.com";
const SITE_NAME = "The India Origin";

// Public manufacturer profiles are safe to cache. ISR avoids repeating the
// full Prisma render for every visitor; updates may take up to 5 minutes.
export const revalidate = 300;

interface PageProps {
  params: Promise<{ slug: string }>;
}

// ---------------------------------------------------------------------------
// DATA LAYER
// Root cause of the ~3.2s "await getManufacturer" in the Lighthouse trace was one
// nested `include` query (location + products + category + certs + reviews + user)
// executed as several dependent round-trips, followed by TWO MORE awaited queries
// (count + aggregate) that only started after it finished (~650ms).
// Now: three independent, cache()-deduped queries that all start together.
// ---------------------------------------------------------------------------

// Pre-build the most recent profiles so the first visitor never pays for rendering.
// Unlisted slugs are still rendered on demand and then cached (dynamicParams = true).
export async function generateStaticParams() {
  try {
    const rows = await prisma.manufacturer.findMany({
      select: { slug: true },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return rows.map((r) => ({ slug: r.slug }));
  } catch {
    return []; // DB unreachable at build time -> fall back to on-demand ISR
  }
}

// Slim query for <head> only. Never gated by products/reviews/certs.
const getManufacturerMeta = cache(async (slug: string) =>
  prisma.manufacturer.findUnique({
    where: { slug },
    select: {
      name: true,
      city: true,
      description: true,
      bannerImage: true,
      logo: true,
      location: { select: { state: true } },
    },
  })
);

// Page body data. `relationLoadStrategy: "join"` collapses the per-relation round-trips
// into one SQL statement (PostgreSQL/MySQL). If your Prisma version still needs
// previewFeatures = ["relationJoins"], add it to schema.prisma; if unsupported, delete this line.
const getManufacturer = cache(async (slug: string) =>
  prisma.manufacturer.findUnique({
    where: { slug },
    relationLoadStrategy: "join",
    include: {
      location: true,
      products: {
        where: { isPublished: true },
        take: 6,
        include: { category: true },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      },
      certificationsList: {
        where: { isVerified: true },
        orderBy: { createdAt: "asc" },
      },
      reviews: {
        take: 5,
        include: { user: { select: { id: true, name: true, image: true } } },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      },
    },
  })
);

// Totals filtered by slug via the relation, so they do NOT wait for manufacturer.id.
// (If your relation fields are not named `manufacturer`, TypeScript will flag it at build.)
const getTotals = cache(async (slug: string) => {
  const [productCount, reviewAggregate] = await Promise.all([
    prisma.product.count({
      where: { manufacturer: { slug }, isPublished: true },
    }),
    prisma.manufacturerReview.aggregate({
      where: { manufacturer: { slug } },
      _count: { _all: true },
      _avg: { rating: true },
    }),
  ]);
  return { productCount, reviewAggregate };
});

function cleanText(value: string | null | undefined, maxLength = 160) {
  return (value || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

function safeJsonLd(data: object) {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

// ======================================================
// 1. DYNAMIC SEO METADATA
// ======================================================

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const manufacturer = await getManufacturerMeta(slug);

  if (!manufacturer) {
    return {
      title: "Manufacturer Not Found | The India Origin",
      robots: {
        index: false,
        follow: true,
      },
    };
  }

  const name = cleanText(manufacturer.name, 100);
  const city = cleanText(manufacturer.city, 60);
  const state = cleanText(manufacturer.location?.state, 60);

  const location = [city, state].filter(Boolean).join(", ");
const descriptionText = cleanText(
  manufacturer.description,
  160
);

const title = location
  ? `${name} - Manufacturer in ${location} | The India Origin`
  : `${name} - Manufacturer in India | The India Origin`;

const description = descriptionText
  ? descriptionText
  : `Explore ${name}, its products, manufacturing capabilities and company information${location ? ` in ${location}` : " in India"}. Connect directly with the manufacturer on The India Origin.`.slice(0, 160);

const canonicalUrl = `${SITE_URL}/manufacturers/${slug}`;

  const image =
    manufacturer.bannerImage ||
    manufacturer.logo ||
    undefined;

  return {
    title,
    description,

    alternates: {
      canonical: canonicalUrl,
    },

    openGraph: {
      type: "website",
      locale: "en_IN",
      siteName: SITE_NAME,
      title,
      description,
      url: canonicalUrl,
      ...(image ? {
        images: [
          {
            url: image,
            alt: `${name} manufacturer profile`,
          },
        ],
      } : {}),
    },

    twitter: {
      card: image ? "summary_large_image" : "summary",
      title,
      description,
      ...(image ? { images: [image] } : {}),
    },

    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-image-preview": "large",
        "max-snippet": -1,
        "max-video-preview": -1,
      },
    },
  };
}

// ======================================================
// 2. MANUFACTURER PROFILE PAGE
// ======================================================

export default async function ManufacturerPage({
  params,
}: PageProps) {
  const { slug } = await params;

  // Start everything at once; no query waits for another.
  const [manufacturer, totals] = await Promise.all([
    getManufacturer(slug),
    getTotals(slug),
  ]);

  if (!manufacturer) {
    notFound();
  }

  const { productCount, reviewAggregate } = totals;

  const canonicalUrl = `${SITE_URL}/manufacturers/${manufacturer.slug}`;

  // Map database review user to frontend buyer property.
  const reviews = (manufacturer.reviews || []).map((review) => ({
    ...review,
    buyer: review.user,
  }));

  const reviewCount = reviewAggregate._count._all;
  const avgRating = reviewAggregate._avg.rating || 0;

  // Factory and company images.
  const mediaPhotos = Array.from(
    new Set(
      [
        manufacturer.bannerImage,
        manufacturer.logo,
        ...(manufacturer.machineImages || []),
      ].filter((url): url is string => Boolean(url))
    )
  );

  // Safely format mainMarkets JSON.
  const formatMarketItem = (item: unknown): string => {
    if (typeof item === "object" && item !== null) {
      const value = item as Record<string, unknown>;

      const region =
        value.region ||
        value.country ||
        value.name ||
        "";

      const percentage =
        value.percentage != null
          ? ` (${value.percentage}%)`
          : "";

      return `${String(region)}${percentage}`.trim();
    }

    return String(item || "").trim();
  };

  let mainMarketsList: string[] = [];

  if (Array.isArray(manufacturer.mainMarkets)) {
    mainMarketsList = manufacturer.mainMarkets
      .map(formatMarketItem)
      .filter(Boolean);
  } else if (typeof manufacturer.mainMarkets === "string") {
    try {
      const parsed = JSON.parse(manufacturer.mainMarkets);

      if (Array.isArray(parsed)) {
        mainMarketsList = parsed
          .map(formatMarketItem)
          .filter(Boolean);
      } else if (parsed && typeof parsed === "object") {
        mainMarketsList = [formatMarketItem(parsed)];
      }
    } catch {
      mainMarketsList = manufacturer.mainMarkets
        ? [manufacturer.mainMarkets]
        : [];
    }
  }

// ======================================================
  // 3. ORGANIZATION STRUCTURED DATA
  // ======================================================

  const organizationSchema = {
    "@context": "https://schema.org",
    "@type": "Organization",

    "@id": `${canonicalUrl}#organization`,

    name: manufacturer.name,
    url: canonicalUrl,

    ...(manufacturer.description
      ? { description: cleanText(manufacturer.description, 500) }
      : {}),

    ...(manufacturer.logo
      ? { logo: manufacturer.logo }
      : {}),

    ...(manufacturer.bannerImage
      ? { image: manufacturer.bannerImage }
      : {}),

    ...(manufacturer.yearEstablished
      ? {
          foundingDate: `${manufacturer.yearEstablished}`,
        }
      : {}),

    ...(manufacturer.phone
      ? { telephone: manufacturer.phone }
      : {}),

    address: {
      "@type": "PostalAddress",
      streetAddress: manufacturer.addressLine,
      addressLocality: manufacturer.city,
      addressRegion: manufacturer.location?.state || "",
      postalCode: manufacturer.pincode,
      addressCountry: "IN",
    },

    ...(reviewCount > 0
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: Number(avgRating.toFixed(5)),
            reviewCount: reviewCount,
            bestRating: 5,
            worstRating: 1,
          },
          review: reviews.slice(0, 5).map((rev) => ({
            "@type": "Review",
            author: {
              "@type": "Person",
              name: rev.buyer?.name || "Verified Buyer",
            },
            datePublished: new Date(rev.createdAt).toISOString().split("T")[0],
            reviewRating: {
              "@type": "Rating",
              ratingValue: rev.rating,
              bestRating: 5,
              worstRating: 1,
            },
            ...(rev.comment
              ? { reviewBody: cleanText(rev.comment, 300) }
              : {}),
          })),
        }
      : {}),

    ...(manufacturer.certificationsList.length > 0
      ? {
          hasCredential: manufacturer.certificationsList.map(
            (cert) => ({
              "@type": "EducationalOccupationalCredential",
              name: cert.name,
              credentialCategory: "Certification",
              ...(cert.issuedBy
                ? {
                    recognizedBy: {
                      "@type": "Organization",
                      name: cert.issuedBy,
                    },
                  }
                : {}),
            })
          ),
        }
      : {}),
  };

  // ======================================================
  // 4. BREADCRUMB STRUCTURED DATA
  // ======================================================

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",

    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: SITE_URL,
      },
      {
        "@type": "ListItem",
        position: 2,
        name: "Manufacturers",
        item: `${SITE_URL}/manufacturers`,
      },
      {
        "@type": "ListItem",
        position: 3,
        name: manufacturer.name,
        item: canonicalUrl,
      },
    ],
  };

  return (
    <>
      {/* JSON-LD: Organization */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: safeJsonLd(organizationSchema),
        }}
      />

      {/* JSON-LD: Breadcrumb */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: safeJsonLd(breadcrumbSchema),
        }}
      />

      {/* Visible breadcrumb navigation */}
      <nav
        aria-label="Breadcrumb"
        className="max-w-6xl mx-auto px-4 py-3 text-xs text-gray-500"
      >
        <ol className="flex flex-wrap items-center gap-2">
          <li>
            <Link href="/" className="hover:text-orange-600">
              Home
            </Link>
          </li>

          <li aria-hidden="true">/</li>

          <li>
            <Link
              href="/manufacturers"
              className="hover:text-orange-600"
            >
              Manufacturers
            </Link>
          </li>

          <li aria-hidden="true">/</li>

          <li
            aria-current="page"
            className="font-semibold text-gray-900"
          >
            {manufacturer.name}
          </li>
        </ol>
      </nav>

      {/* Manufacturer profile */}
      <ManufacturerProfileClient
        manufacturer={{
          ...manufacturer,
          reviews,
          productCount,
          reviewCount,
          mainMarketsList,
          mediaPhotos,

          reviewStats: {
            reviewCount,
            avgRating,

            // Do not invent separate service/shipping/quality
            // ratings from the overall rating.
            avgService: 0,
            avgShipping: 0,
            avgQuality: 0,
          },
        }}
      />
    </>
  );
}
