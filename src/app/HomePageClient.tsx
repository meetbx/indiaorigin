"use client";

import React, {
  useState,
  useEffect,
  useCallback,
  useRef,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";

import { Header } from "@/components/layout/Header";
import { FilterBar } from "@/components/marketplace/FilterBar";
import { ProductGrid } from "@/components/marketplace/ProductGrid";
import { FeaturedSection } from "@/components/marketplace/FeaturedSection";
import {
  Product,
  ProductApiResponse,
} from "@/types/marketplace";

type HomeProductsCacheEntry = {
  data: Product[];
  hasMore: boolean;
  page: number;
  savedAt: number;
};

type HomePageClientProps = {
  initialProducts: Product[];
  initialHasMore: boolean;
  initialError: string | null;
};

const homeProductsCache = new Map<string, HomeProductsCacheEntry>();
const HOME_CACHE_TTL_MS = 2 * 60 * 1000;

const homeCacheKey = (search: string, category: string) =>
  `indiaorigin:home-products:v2:${encodeURIComponent(
    search.trim()
  )}:${encodeURIComponent(category || "all")}`;


function readHomeCache(key: string): HomeProductsCacheEntry | null {
  const inMemory = homeProductsCache.get(key);

  if (inMemory && Date.now() - inMemory.savedAt < HOME_CACHE_TTL_MS) {
    return inMemory;
  }

  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as HomeProductsCacheEntry;

    if (
      !parsed ||
      !Array.isArray(parsed.data) ||
      typeof parsed.savedAt !== "number" ||
      Date.now() - parsed.savedAt >= HOME_CACHE_TTL_MS
    ) {
      window.sessionStorage.removeItem(key);
      homeProductsCache.delete(key);
      return null;
    }

    homeProductsCache.set(key, parsed);
    return parsed;
  } catch {
    return null;
  }
}

function writeHomeCache(
  key: string,
  entry: HomeProductsCacheEntry
) {
  homeProductsCache.set(key, entry);

  try {
    window.sessionStorage.setItem(key, JSON.stringify(entry));
  } catch {
    // sessionStorage is optional.
  }
}

function mergeUniqueProducts(
  existing: Product[],
  incoming: Product[]
): Product[] {
  const seen = new Set(existing.map((product) => product.id));

  const merged = [...existing];

  for (const product of incoming) {
    if (!seen.has(product.id)) {
      seen.add(product.id);
      merged.push(product);
    }
  }

  return merged;
}

export default function HomePageClient({
  initialProducts,
  initialHasMore,
  initialError,
}: HomePageClientProps) {
  const router = useRouter();

  const [searchQuery, setSearchQuery] = useState("");
  const [activeTopTab, setActiveTopTab] = useState("products");
  const [selectedCategory, setSelectedCategory] = useState("all");

  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(initialError);

  // Keep the latest product list accessible to async operations.
  const productsRef = useRef<Product[]>(initialProducts);

  // Prevent outdated requests from overwriting newer results.
  const requestIdRef = useRef(0);
  const requestInFlightRef = useRef(false);

  // Seed server-rendered products only if there is no valid cache.
  // Never overwrite an existing valid cache with potentially stale props.
  useEffect(() => {
    const key = homeCacheKey("", "all");
    const existing = readHomeCache(key);

    if (!existing && initialProducts.length > 0) {
      writeHomeCache(key, {
        data: initialProducts,
        hasMore: initialHasMore,
        page: 1,
        savedAt: Date.now(),
      });
    }
  }, [initialProducts, initialHasMore]);

  const fetchProducts = useCallback(
    async (
      isFirstPage: boolean,
      pageNum: number,
      signal?: AbortSignal
    ) => {
      const requestId = ++requestIdRef.current;

      requestInFlightRef.current = true;

      const cacheKey = homeCacheKey(searchQuery, selectedCategory);

      const cached =
        isFirstPage && pageNum === 1
          ? readHomeCache(cacheKey)
          : null;

      // Display cached products immediately.
      if (cached) {
        productsRef.current = cached.data;
        setProducts(cached.data);
        setHasMore(cached.hasMore);
        setPage(cached.page);
      }

      setIsLoading(!cached);
      setError(null);

      try {
        const params = new URLSearchParams({
          page: pageNum.toString(),
          limit: "12",
          search: searchQuery,
          category: selectedCategory,
        });

        const response = await fetch(
          `/api/products?${params.toString()}`,
          {
            signal,
            cache: "no-store",
          }
        );

        if (!response.ok) {
          throw new Error(`Request failed (${response.status})`);
        }

        const result: ProductApiResponse = await response.json();

        if (!result.success) {
          throw new Error(result.error || "Failed to load products");
        }

        // Ignore aborted or outdated responses.
        if (
          signal?.aborted ||
          requestId !== requestIdRef.current
        ) {
          return;
        }

        let updatedProducts: Product[];

        if (isFirstPage) {
          updatedProducts = mergeUniqueProducts([], result.data);
        } else {
          updatedProducts = mergeUniqueProducts(
            productsRef.current,
            result.data
          );
        }

        // Update the ref and React state together.
        productsRef.current = updatedProducts;
        setProducts(updatedProducts);

        setHasMore(result.pagination.hasMore);
        setPage(result.pagination.page);

        // Save both first-page refreshes and Load More results.
        writeHomeCache(cacheKey, {
          data: updatedProducts,
          hasMore: result.pagination.hasMore,
          page: result.pagination.page,
          savedAt: Date.now(),
        });
      } catch (err) {
        if (
          signal?.aborted ||
          requestId !== requestIdRef.current
        ) {
          return;
        }

        const message =
          err instanceof Error
            ? err.message
            : "An unexpected error occurred.";

        // Keep cached products visible if refresh fails.
        if (!cached) {
          setError(message);
        }
      } finally {
        if (requestId === requestIdRef.current) {
          requestInFlightRef.current = false;
          setIsLoading(false);
        }
      }
    },
    [searchQuery, selectedCategory]
  );

  // Remember the previous filters so we can distinguish a real filter
  // change from the initial mount / a return to this page.
  const prevFiltersRef = useRef({
    search: searchQuery,
    category: selectedCategory,
  });

  useEffect(() => {
    const previousFilters = prevFiltersRef.current;
    const filtersChanged =
      previousFilters.search !== searchQuery ||
      previousFilters.category !== selectedCategory;

    prevFiltersRef.current = {
      search: searchQuery,
      category: selectedCategory,
    };

    const cacheKey = homeCacheKey(searchQuery, selectedCategory);
    const cached = readHomeCache(cacheKey);

    // On an initial mount or a Back return, reuse an existing cache entry.
    // Hydrate React state from the cache without making another API request.
    if (!filtersChanged && cached) {
      productsRef.current = cached.data;
      setProducts(cached.data);
      setHasMore(cached.hasMore);
      setPage(cached.page);
      setIsLoading(false);
      setError(null);
      return;
    }

    // The default homepage already has server-rendered products.
    // Use them instead of immediately requesting the same first page again.
    const isDefaultView =
      searchQuery.trim() === "" && selectedCategory === "all";

    if (!filtersChanged && isDefaultView && productsRef.current.length > 0) {
      setIsLoading(false);
      return;
    }

    // Fetch on actual search/category changes, or when there is no data yet.
    const controller = new AbortController();

    void fetchProducts(true, 1, controller.signal);

    return () => {
      controller.abort();
    };
  }, [searchQuery, selectedCategory, fetchProducts]);

  const handleSearchSubmit = (event: React.FormEvent) => {
    event.preventDefault();

    const query = searchQuery.trim();

    router.push(
      query
        ? `/search?q=${encodeURIComponent(query)}`
        : "/search"
    );
  };

  const handleSearchClick = () => {
    const query = searchQuery.trim();

    router.push(
      query
        ? `/search?q=${encodeURIComponent(query)}`
        : "/search"
    );
  };

  const handleLoadMore = () => {
    if (
      !requestInFlightRef.current &&
      !isLoading &&
      hasMore
    ) {
      void fetchProducts(false, page + 1);
    }
  };

  const handleRetry = () => {
    if (!requestInFlightRef.current) {
      void fetchProducts(true, 1);
    }
  };

  const handleClearFilters = () => {
    setSearchQuery("");
    setSelectedCategory("all");
  };

  return (
    <>
      {/* MOBILE VIEW (Unchanged — < lg) */}
      <div className="lg:hidden min-h-screen bg-[#F8FAFC] text-slate-900 pb-20 md:pb-10 font-sans">
        <Header
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          onSearchSubmit={handleSearchSubmit}
          onSearchClick={handleSearchClick}
          activeTopTab={activeTopTab}
          setActiveTopTab={setActiveTopTab}
        />

        <FilterBar
          activeFilter=""
          setActiveFilter={() => {}}
          selectedCategory={selectedCategory}
          setSelectedCategory={setSelectedCategory}
        />

        <main>
          <h1 className="sr-only">
            The India Origin - Direct B2B Marketplace for Verified Indian Manufacturers
          </h1>
          <ProductGrid
            products={products}
            isLoading={isLoading}
            error={error}
            hasMore={hasMore}
            onLoadMore={handleLoadMore}
            onRetry={handleRetry}
            onClearFilters={handleClearFilters}
          />

          <FeaturedSection />
        </main>
      </div>

      {/* LAPTOP / DESKTOP VIEW (>= lg) */}
      <div className="hidden lg:block min-h-screen bg-[#F8FAFC] text-slate-900 pb-14 font-sans">
        <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-6 py-3.5">
            <div className="flex items-center gap-7 shrink-0">
              <Link href="/" className="flex items-center shrink-0">
                <img
                  src="/images/indiaorigin-logo.png"
                  alt="The India Origin"
                  className="h-9 w-auto object-contain"
                />
              </Link>

              <nav className="flex items-center gap-5 text-xs font-medium text-slate-600">
                <Link href="/" className="text-slate-900 font-semibold hover:text-[#FF5500] transition-colors">
                  Marketplace
                </Link>
                <Link href="/categories" className="hover:text-[#FF5500] transition-colors">
                  Categories
                </Link>
                <Link href="/search" className="hover:text-[#FF5500] transition-colors">
                  Suppliers
                </Link>
                <Link href="/rfq" className="hover:text-[#FF5500] transition-colors">
                  Post RFQ
                </Link>
              </nav>
            </div>

            <form
              onSubmit={handleSearchSubmit}
              className="flex flex-1 max-w-xl items-center gap-2 rounded-full border border-slate-200 bg-slate-50/90 pl-4 pr-1.5 py-1 focus-within:border-[#FF5500] focus-within:bg-white transition-all"
            >
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onClick={handleSearchClick}
                placeholder="Search products, suppliers or factories..."
                className="w-full bg-transparent text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none py-1.5"
              />
              <button
                type="submit"
                className="rounded-full bg-[#FF5500] hover:bg-[#e64d00] text-white text-xs font-semibold px-4 py-1.5 transition-colors shrink-0"
              >
                Search
              </button>
            </form>

            <div className="flex items-center gap-3 shrink-0 text-xs font-medium">
              <Link
                href="/messages"
                className="rounded-full border border-slate-200 bg-white px-3.5 py-2 text-slate-700 hover:bg-slate-50 transition-colors"
              >
                Messages
              </Link>
              <Link
                href="/account"
                className="rounded-full bg-slate-900 px-4 py-2 text-white hover:bg-slate-800 transition-colors"
              >
                Account
              </Link>
            </div>
          </div>

          <div className="border-t border-slate-100 bg-white">
            <div className="mx-auto max-w-7xl px-6">
              <FilterBar
                activeFilter=""
                setActiveFilter={() => {}}
                selectedCategory={selectedCategory}
                setSelectedCategory={setSelectedCategory}
              />
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-7xl px-6 pt-6 space-y-8">
          {(searchQuery || selectedCategory !== "all") && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleClearFilters}
                className="text-xs font-medium text-[#FF5500] hover:underline"
              >
                Reset filters
              </button>
            </div>
          )}

          <section className="rounded-2xl border border-slate-200/70 bg-white p-5 shadow-2xs">
            <ProductGrid
              products={products}
              isLoading={isLoading}
              error={error}
              hasMore={hasMore}
              onLoadMore={handleLoadMore}
              onRetry={handleRetry}
              onClearFilters={handleClearFilters}
            />
          </section>

          <section className="rounded-2xl border border-slate-200/70 bg-white p-6 shadow-2xs">
            <FeaturedSection />
          </section>
        </main>
      </div>
    </>
  );
}
