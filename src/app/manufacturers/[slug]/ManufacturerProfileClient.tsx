"use client";

import React, { useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Search,
  ShoppingCart,
  Share2,
  Heart,
  MessageSquare,
  BadgeCheck,
  MapPin,
  Star,
  ShieldCheck,
  Check,
  Building2,
  Globe,
  Award,
  Package,
  Copy,
  Layers,
  Send,
  Image as ImageIcon,
} from "lucide-react";
import BadgeDisplay from "@/components/marketplace/BadgeDisplay";

// Keep rarely-used and catalog-only code out of the initial profile bundle.
const InquiryModal = dynamic(() => import("./InquiryModal"), {
  ssr: false,
  loading: () => null,
});
const ProductCard = dynamic(
  () => import("@/components/marketplace/ProductGrid").then((mod) => mod.ProductCard),
  { loading: () => <div className="min-h-56 rounded-xl bg-slate-100 animate-pulse" /> }
);

/**
 * Ask Cloudinary to deliver correctly-sized, modern, compressed images.
 * Existing Cloudinary transformations are preserved except f/q/w/c, which
 * are deliberately replaced for this display size. Non-Cloudinary URLs pass
 * through unchanged.
 */
function cloudinaryImage(url: string | undefined, width: number): string {
  if (!url) return "";
  const marker = "/upload/";
  const markerIndex = url.indexOf(marker);
  if (markerIndex === -1 || !url.includes("res.cloudinary.com")) return url;

  const prefix = url.slice(0, markerIndex + marker.length);
  const path = url.slice(markerIndex + marker.length);
  const segments = path.split("/");
  const firstSegmentIsTransform = /^(f_|q_|w_|h_|c_|dpr_|e_|fl_)/.test(segments[0]);
  const existing = firstSegmentIsTransform ? segments.shift()!.split(",") : [];
  const keep = existing.filter((part) => !/^(f_|q_|w_|c_)/.test(part));
  const transforms = ["f_auto", "q_auto", `w_${width}`, "c_limit", ...keep].join(",");
  return `${prefix}${transforms}/${segments.join("/")}`;
}

interface Props {
  manufacturer: any;
}

export default function ManufacturerProfileClient({ manufacturer }: Props) {
  const router = useRouter();

  // Navigation State
  const [activeTab, setActiveTab] = useState<"home" | "products" | "profile">("profile");
  const [profileSubTab, setProfileSubTab] = useState<"overview" | "capability" | "certifications">("overview");
  const [certFilter, setCertFilter] = useState<string>("All");

  // Interaction State
  const [isFavorited, setIsFavorited] = useState(false);
  const [storeSearch, setStoreSearch] = useState("");
  const [activeMediaTab, setActiveMediaTab] = useState<"photos" | "videos">("photos");
  const [selectedPhotoIndex, setSelectedPhotoIndex] = useState(0);
  const [copiedCertId, setCopiedCertId] = useState<string | null>(null);

// Reviews State
const [reviewsList, setReviewsList] = useState<any[]>(manufacturer.reviews || []);
const [reviewsPage, setReviewsPage] = useState(1);
const [reviewTotalCount, setReviewTotalCount] = useState<number>(Number(manufacturer.reviewCount ?? (manufacturer.reviews || []).length));
const [isLoadingReviews, setIsLoadingReviews] = useState(false);
const [showAllReviews, setShowAllReviews] = useState<boolean>(false);
const [productsList, setProductsList] = useState<any[]>(manufacturer.products || []);
const [productsPage, setProductsPage] = useState(1);
const [isLoadingProducts, setIsLoadingProducts] = useState(false);
const [isReviewFormOpen, setIsReviewFormOpen] = useState<boolean>(false);
const [userRating, setUserRating] = useState<number>(5);
const [hoverRating, setHoverRating] = useState<number>(0);
const [userComment, setUserComment] = useState<string>("");
const [isSubmittingReview, setIsSubmittingReview] = useState<boolean>(false);
const [reviewError, setReviewError] = useState<string | null>(null);
const [reviewSuccess, setReviewSuccess] = useState<boolean>(false);

  // Modals
  const [isInquiryOpen, setIsInquiryOpen] = useState(false);
  const [selectedProductForInquiry, setSelectedProductForInquiry] = useState<any>(null);

  // Derived Values
  const currentYear = new Date().getFullYear();
  const yearsInBusiness = manufacturer.yearEstablished
    ? currentYear - manufacturer.yearEstablished
    : null;

  const photos: string[] = manufacturer.mediaPhotos || [];
  const certsList = manufacturer.certificationsList || [];
  const stringCerts = manufacturer.certifications || [];

  // Dynamically calculate stats from reviewsList
  const reviewCount = reviewTotalCount;
  const avgRating = Number(
    manufacturer.reviewStats?.avgRating ??
    (reviewsList.length > 0
      ? reviewsList.reduce((acc: number, r: any) => acc + r.rating, 0) / reviewsList.length
      : 0)
  );
  const productCount = Number(manufacturer.productCount ?? productsList.length);
  const reviewStats = {
    reviewCount,
    avgRating,
    avgService: manufacturer.reviewStats?.avgService || 0,
    avgShipping: manufacturer.reviewStats?.avgShipping || 0,
    avgQuality: manufacturer.reviewStats?.avgQuality || 0,
  };

  // Filter certifications by category
  const filteredCerts = certsList.filter((c: any) => {
    if (certFilter === "All") return true;
    return c.category === certFilter;
  });

  // Action Handlers
  const handleChatNow = () => {
    if (typeof window !== "undefined" && (window as any).triggerAuthAction) {
      (window as any).triggerAuthAction(() => {
        router.push(`/chat?manufacturerId=${manufacturer.id}`);
      });
    } else {
      router.push(`/chat?manufacturerId=${manufacturer.id}`);
    }
  };

  const handleOpenInquiry = (product?: any) => {
    setSelectedProductForInquiry(product || null);
    setIsInquiryOpen(true);
  };

  const handleCopyCertNo = (certNo: string, id: string) => {
    navigator.clipboard.writeText(certNo);
    setCopiedCertId(id);
    setTimeout(() => setCopiedCertId(null), 2000);
  };

  const handleStoreSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!storeSearch.trim()) return;
    setActiveTab("products");
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: manufacturer.name,
          url: window.location.href,
        });
      } catch (err) {
        // Fallback copy
      }
    } else {
      navigator.clipboard.writeText(window.location.href);
      alert("Store link copied to clipboard!");
    }
  };

  const loadMoreProducts = async () => {
    if (isLoadingProducts || productsList.length >= productCount) return;
    setIsLoadingProducts(true);
    try {
      const nextPage = productsPage + 1;
      const response = await fetch(
        `/api/manufacturers/${encodeURIComponent(manufacturer.slug)}/catalog?type=products&page=${nextPage}&limit=6`
      );
      if (!response.ok) throw new Error("Unable to load more products");
      const data = await response.json();
      setProductsList((current) => [...current, ...(data.items || [])]);
      setProductsPage(nextPage);
    } catch (error) {
      console.error("Manufacturer products pagination failed:", error);
    } finally {
      setIsLoadingProducts(false);
    }
  };

  const loadMoreReviews = async () => {
    if (isLoadingReviews || reviewsList.length >= reviewCount) return;
    setIsLoadingReviews(true);
    try {
      const nextPage = reviewsPage + 1;
      const response = await fetch(
        `/api/manufacturers/${encodeURIComponent(manufacturer.slug)}/catalog?type=reviews&page=${nextPage}&limit=5`
      );
      if (!response.ok) throw new Error("Unable to load more reviews");
      const data = await response.json();
      setReviewsList((current) => [...current, ...(data.items || [])]);
      setReviewsPage(nextPage);
    } catch (error) {
      console.error("Manufacturer reviews pagination failed:", error);
    } finally {
      setIsLoadingReviews(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setReviewError(null);
    setReviewSuccess(false);

    if (userRating < 1 || userRating > 5) {
      setReviewError("Please select a star rating.");
      return;
    }

    setIsSubmittingReview(true);
    try {
      const res = await fetch(`/api/manufacturers/${manufacturer.slug}/reviews`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rating: userRating,
          comment: userComment,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to submit review");
      }

      setReviewsList((prev) => [data.review, ...prev]);
      setReviewTotalCount((count) => count + 1);
      setUserComment("");
      setUserRating(5);
      setReviewSuccess(true);
      setIsReviewFormOpen(false);
      router.refresh();
    } catch (err: any) {
      setReviewError(err.message || "Something went wrong.");
    } finally {
      setIsSubmittingReview(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6F9] text-gray-900 pb-24 lg:pb-12">
      {/* ========================================================= */}
      {/* 1. TOP NAVIGATION HEADER                                   */}
      {/* ========================================================= */}
      <header className="sticky top-0 z-30 bg-white border-b border-gray-200 px-3 py-2.5 shadow-sm">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-2">
          <button
            onClick={() => router.back()}
            className="p-1.5 rounded-full hover:bg-gray-100 text-gray-700 transition"
            aria-label="Back"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          {/* Search Store Bar */}
          <form onSubmit={handleStoreSearch} className="flex-1 max-w-xl flex items-center bg-gray-100 rounded-full px-3 py-1.5 text-xs">
            <span className="text-gray-500 font-medium border-r border-gray-300 pr-2 mr-2 whitespace-nowrap hidden sm:inline">
              This store
            </span>
            <Search className="w-4 h-4 text-gray-400 mr-2 shrink-0" />
            <input
              type="text"
              placeholder={`Search in ${manufacturer.name}...`}
              value={storeSearch}
              onChange={(e) => setStoreSearch(e.target.value)}
              className="w-full bg-transparent border-none outline-none text-gray-800 placeholder-gray-400"
            />
          </form>

          {/* Cart & Share Actions */}
          <div className="flex items-center gap-1">
            <Link href="/cart" className="p-2 rounded-full hover:bg-gray-100 text-gray-700 relative">
              <ShoppingCart className="w-5 h-5" />
            </Link>
            <button onClick={handleShare} className="p-2 rounded-full hover:bg-gray-100 text-gray-700">
              <Share2 className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-0 sm:px-4 pt-0 sm:pt-4">
        {/* ========================================================= */}
        {/* 2. MANUFACTURER IDENTITY CARD                              */}
        {/* ========================================================= */}
        <section className="bg-white p-4 sm:p-6 sm:rounded-2xl border-b sm:border border-gray-200 shadow-sm">
          {manufacturer.badge && manufacturer.badge !== "NONE" ? (
            <div className="mb-2">
              <BadgeDisplay badge={manufacturer.badge} />
            </div>
          ) : manufacturer.isVerified ? (
            <div className="inline-flex items-center gap-1.5 text-blue-700 bg-blue-50 text-[11px] font-semibold px-2.5 py-1 rounded-md mb-2 border border-blue-100">
              <BadgeCheck className="w-4 h-4 text-blue-600 fill-blue-100" />
              <span>Verified Direct Manufacturer</span>
            </div>
          ) : null}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              {manufacturer.logo ? (
                <img
                  src={cloudinaryImage(manufacturer.logo, 192)}
                  alt={`${manufacturer.name} logo`}
                  width={80}
                  height={80}
                  loading="eager"
                  decoding="async"
                  className="w-16 h-16 sm:w-20 sm:h-20 object-cover rounded-xl border border-gray-200 bg-white shrink-0"
                />
              ) : (
                <div className="w-16 h-16 sm:w-20 sm:h-20 bg-slate-100 rounded-xl border border-gray-200 flex items-center justify-center shrink-0 text-slate-400 font-bold text-xl">
                  {manufacturer.name.charAt(0)}
                </div>
              )}

              <div>
                <h1 className="text-lg sm:text-2xl font-extrabold text-gray-900 leading-tight">
                  {manufacturer.name}
                </h1>

                <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-gray-600">
                  {reviewStats.avgRating > 0 && (
                    <span className="font-bold text-gray-900 flex items-center gap-1">
                      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                      {reviewStats.avgRating.toFixed(1)}/5
                    </span>
                  )}

                  {yearsInBusiness !== null && (
                    <>
                      <span>•</span>
                      <span className="font-medium">{yearsInBusiness} yrs exp</span>
                    </>
                  )}

                  <span>•</span>
                  <span className="flex items-center gap-1 font-medium">
                    <MapPin className="w-3.5 h-3.5 text-gray-400" />
                    {manufacturer.city}, {manufacturer.location?.state || "India"}
                  </span>
                </div>
              </div>
            </div>

            {/* Favorite & Chat Buttons */}
            <div className="flex items-center gap-2 mt-2 sm:mt-0">
              <button
                onClick={() => setIsFavorited(!isFavorited)}
                className={`p-2.5 rounded-xl border transition flex items-center justify-center ${
                  isFavorited
                    ? "bg-rose-50 border-rose-200 text-rose-600"
                    : "border-gray-300 hover:bg-gray-50 text-gray-700"
                }`}
                aria-label="Save Manufacturer"
              >
                <Heart className={`w-5 h-5 ${isFavorited ? "fill-rose-600" : ""}`} />
              </button>

              <button
                onClick={handleChatNow}
                className="flex-1 sm:flex-initial px-5 py-2.5 rounded-xl border border-gray-300 font-bold text-xs sm:text-sm text-gray-800 hover:bg-gray-50 transition flex items-center justify-center gap-2 shadow-sm"
              >
                <MessageSquare className="w-4 h-4 text-blue-600" />
                Chat Now
              </button>
            </div>
          </div>
        </section>

        {/* Manufacturer Description - SEO Content */}
        {manufacturer.description && (
          <section className="bg-white p-4 sm:p-6 sm:rounded-2xl border border-gray-200 shadow-sm mt-3">
            <h2 className="text-base sm:text-lg font-bold text-gray-900 mb-3">
              About {manufacturer.name}
            </h2>

            <div className="text-sm text-gray-700 leading-7 whitespace-pre-line">
              {manufacturer.description}
            </div>

            <p className="mt-3 text-xs text-gray-500">
              Manufacturer location: {manufacturer.city},{" "}
              {manufacturer.location?.state || "India"}
            </p>
          </section>
        )}

        {/* ========================================================= */}
        {/* 3. MAIN TABS NAVIGATION                                    */}
        {/* ========================================================= */}
        <nav className="bg-white border-b border-gray-200 sticky top-[53px] z-20 px-4 mt-2 sm:mt-4 sm:rounded-t-2xl shadow-sm">
          <div className="flex gap-6 overflow-x-auto scrollbar-none text-sm font-semibold">
            <button
              onClick={() => setActiveTab("home")}
              className={`py-3.5 border-b-2 whitespace-nowrap transition ${
                activeTab === "home"
                  ? "border-[#FF5500] text-[#FF5500]"
                  : "border-transparent text-gray-600 hover:text-gray-900"
              }`}
            >
              Home
            </button>
            <button
              onClick={() => setActiveTab("products")}
              className={`py-3.5 border-b-2 whitespace-nowrap transition ${
                activeTab === "products"
                  ? "border-[#FF5500] text-[#FF5500]"
                  : "border-transparent text-gray-600 hover:text-gray-900"
              }`}
            >
              Products ({productCount})
            </button>
            <button
              onClick={() => setActiveTab("profile")}
              className={`py-3.5 border-b-2 whitespace-nowrap transition ${
                activeTab === "profile"
                  ? "border-[#FF5500] text-[#FF5500]"
                  : "border-transparent text-gray-600 hover:text-gray-900"
              }`}
            >
              Company Profile
            </button>
          </div>
        </nav>

        {/* TAB CONTENT AREAS */}
        {activeTab === "profile" && (
          <div className="space-y-4 mt-2 sm:mt-4">
            {/* ========================================================= */}
            {/* 4. COMPANY PROFILE SUB-NAVIGATION                          */}
            {/* ========================================================= */}
            <div className="bg-white p-3 sm:rounded-xl border border-gray-200 flex gap-2 overflow-x-auto scrollbar-none">
              <button
                onClick={() => setProfileSubTab("overview")}
                className={`px-4 py-2 rounded-full text-xs font-bold transition whitespace-nowrap ${
                  profileSubTab === "overview"
                    ? "bg-slate-900 text-white"
                    : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                }`}
              >
                Overview
              </button>
              <button
                onClick={() => setProfileSubTab("capability")}
                className={`px-4 py-2 rounded-full text-xs font-bold transition whitespace-nowrap ${
                  profileSubTab === "capability"
                    ? "bg-slate-900 text-white"
                    : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                }`}
              >
                Manufacturer capability
              </button>
              {(certsList.length > 0 || stringCerts.length > 0) && (
                <button
                  onClick={() => setProfileSubTab("certifications")}
                  className={`px-4 py-2 rounded-full text-xs font-bold transition whitespace-nowrap ${
                    profileSubTab === "certifications"
                      ? "bg-slate-900 text-white"
                      : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                  }`}
                >
                  Certifications
                </button>
              )}
            </div>

            {/* ========================================================= */}
            {/* 5. MEDIA GALLERY                                           */}
            {/* ========================================================= */}
            {photos.length > 0 && (
              <section className="bg-white p-4 sm:rounded-2xl border border-gray-200 shadow-sm space-y-3">
                <div className="relative rounded-xl overflow-hidden bg-slate-900 aspect-video max-h-[380px] flex items-center justify-center">
                  <img
                    src={cloudinaryImage(photos[selectedPhotoIndex], 1280)}
                    alt={`Factory photo ${selectedPhotoIndex + 1}`}
                    width={1280}
                    height={720}
                    loading={selectedPhotoIndex === 0 ? "eager" : "lazy"}
                    fetchPriority={selectedPhotoIndex === 0 ? "high" : "auto"}
                    decoding="async"
                    className="w-full h-full object-cover"
                  />

                  <div className="absolute bottom-3 left-3 flex gap-2">
                    <button
                      onClick={() => setActiveMediaTab("photos")}
                      className="bg-black/70 backdrop-blur-md text-white text-[11px] font-bold px-3 py-1.5 rounded-full flex items-center gap-1.5 border border-white/20"
                    >
                      <ImageIcon className="w-3.5 h-3.5" /> Photos
                    </button>
                  </div>

                  <div className="absolute bottom-3 right-3 bg-black/70 backdrop-blur-md text-white text-xs font-semibold px-2.5 py-1 rounded-full border border-white/20">
                    {selectedPhotoIndex + 1}/{photos.length}
                  </div>
                </div>

                <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
                  {photos.map((imgUrl, idx) => (
                    <button
                      key={idx}
                      onClick={() => setSelectedPhotoIndex(idx)}
                      className={`w-20 h-14 rounded-lg overflow-hidden border-2 shrink-0 transition ${
                        selectedPhotoIndex === idx ? "border-[#FF5500]" : "border-transparent opacity-70 hover:opacity-100"
                      }`}
                    >
                      <img
                        src={cloudinaryImage(imgUrl, 240)}
                        alt={`Factory photo thumbnail ${idx + 1}`}
                        width={160}
                        height={112}
                        loading="lazy"
                        fetchPriority="low"
                        decoding="async"
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* ========================================================= */}
            {/* 6. PERFORMANCE SUMMARY METRICS                             */}
            {/* ========================================================= */}
            <section className="bg-white p-4 sm:rounded-2xl border border-gray-200 shadow-sm">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                {reviewStats.avgRating > 0 && (
                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                    <div className="text-xl font-extrabold text-gray-900 flex items-center justify-center gap-1">
                      {reviewStats.avgRating.toFixed(1)}
                      <span className="text-xs text-gray-500 font-normal">({reviewStats.reviewCount})</span>
                    </div>
                    <p className="text-[11px] text-gray-500 mt-0.5">Buyer Reviews</p>
                  </div>
                )}

                {manufacturer.onTimeDispatchRate !== null && manufacturer.onTimeDispatchRate !== undefined && (
                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                    <div className="text-xl font-extrabold text-emerald-600">
                      {manufacturer.onTimeDispatchRate.toFixed(1)}%
                    </div>
                    <p className="text-[11px] text-gray-500 mt-0.5">On-time dispatch</p>
                  </div>
                )}

                {yearsInBusiness !== null && (
                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                    <div className="text-xl font-extrabold text-gray-900">{yearsInBusiness} yrs</div>
                    <p className="text-[11px] text-gray-500 mt-0.5">Years in business</p>
                  </div>
                )}

                {manufacturer.factoryAreaSqFt && (
                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                    <div className="text-xl font-extrabold text-gray-900">
                      {manufacturer.factoryAreaSqFt.toLocaleString()}
                    </div>
                    <p className="text-[11px] text-gray-500 mt-0.5">Sq Ft Factory Area</p>
                  </div>
                )}
              </div>
            </section>

            {/* ========================================================= */}
            {/* 7. VERIFIED CAPABILITY SECTION                             */}
            {/* ========================================================= */}
            {(profileSubTab === "overview" || profileSubTab === "capability") && (
              <section className="bg-white p-4 sm:p-6 sm:rounded-2xl border border-gray-200 shadow-sm space-y-6">
                <div className="flex items-center justify-between border-b pb-3">
                  <h2 className="text-base sm:text-lg font-bold text-gray-900 flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-blue-600" />
                    Verified capability
                  </h2>
                </div>

                {(manufacturer.annualTurnover || manufacturer.mainMarketsList.length > 0 || yearsInBusiness) && (
                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                    <h3 className="text-xs font-extrabold text-gray-700 uppercase tracking-wider flex items-center gap-1.5">
                      <Globe className="w-4 h-4 text-blue-600" />
                      Trade & Market
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      {yearsInBusiness !== null && (
                        <div>
                          <span className="text-gray-500 block">Years operating</span>
                          <span className="font-bold text-gray-900 text-sm">{yearsInBusiness} Years</span>
                        </div>
                      )}

                      {manufacturer.annualTurnover && (
                        <div>
                          <span className="text-gray-500 block">Annual Turnover / Revenue</span>
                          <span className="font-bold text-gray-900 text-sm">{manufacturer.annualTurnover}</span>
                        </div>
                      )}

                      {manufacturer.mainMarketsList.length > 0 && (
                        <div className="sm:col-span-2">
                          <span className="text-gray-500 block mb-1">Main Markets</span>
                          <div className="flex flex-wrap gap-1.5">
                            {manufacturer.mainMarketsList.map((market: string, i: number) => (
                              <span key={i} className="bg-white px-2.5 py-1 rounded-md border text-gray-700 font-medium text-[11px]">
                                {market}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                  <h3 className="text-xs font-extrabold text-gray-700 uppercase tracking-wider flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 text-blue-600" />
                    Manufacturing Capability
                  </h3>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                    {manufacturer.factoryAreaSqFt && (
                      <div>
                        <span className="text-gray-500 block">Factory Area</span>
                        <span className="font-bold text-gray-900 text-sm">{manufacturer.factoryAreaSqFt.toLocaleString()} Sq Ft</span>
                      </div>
                    )}

                    {manufacturer.rndEngineers !== null && manufacturer.rndEngineers !== undefined && (
                      <div>
                        <span className="text-gray-500 block">R&D Engineers</span>
                        <span className="font-bold text-gray-900 text-sm">{manufacturer.rndEngineers} Staff</span>
                      </div>
                    )}

                    {manufacturer.responseTimeHours !== null && manufacturer.responseTimeHours !== undefined && (
                      <div>
                        <span className="text-gray-500 block">Avg. Response Time</span>
                        <span className="font-bold text-gray-900 text-sm font-mono">&le; {manufacturer.responseTimeHours}h</span>
                      </div>
                    )}

                    {manufacturer.gstNumber && (
                      <div className="col-span-2">
                        <span className="text-gray-500 block">GSTIN / Tax ID</span>
                        <span className="font-mono font-bold text-emerald-700">{manufacturer.gstNumber}</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="border-t pt-4 text-xs text-gray-600">
                  <span className="font-bold text-gray-900 block mb-1">Factory Location & Address</span>
                  <p>{manufacturer.addressLine}</p>
                  <p>{manufacturer.city}, {manufacturer.location?.state} - {manufacturer.pincode}</p>
                </div>
              </section>
            )}

            {/* ========================================================= */}
            {/* 8. CERTIFICATIONS SECTION                                 */}
            {/* ========================================================= */}
            {(profileSubTab === "overview" || profileSubTab === "certifications") &&
              (certsList.length > 0 || stringCerts.length > 0) && (
                <section className="bg-white p-4 sm:p-6 sm:rounded-2xl border border-gray-200 shadow-sm space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base sm:text-lg font-bold text-gray-900 flex items-center gap-2">
                      <Award className="w-5 h-5 text-blue-600" />
                      Certifications & Standards
                    </h2>
                  </div>

                  {filteredCerts.length > 0 ? (
                    <div className="flex gap-3 overflow-x-auto pb-2 pt-1 snap-x scrollbar-none">
                      {filteredCerts.map((cert: any) => (
                        <div
                          key={cert.id}
                          className="w-[250px] sm:w-[270px] shrink-0 snap-start bg-slate-50/80 p-4 rounded-xl border border-slate-200 flex flex-col justify-between hover:border-slate-300 transition-all shadow-xs"
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2 mb-2">
                              <h3 className="font-extrabold text-sm text-gray-900 leading-snug line-clamp-1">
                                {cert.name}
                              </h3>
                              {cert.logo ? (
                                <img
                                  src={cert.logo}
                                  alt={cert.name}
                                  className="h-6 w-auto max-w-[40px] object-contain shrink-0"
                                />
                              ) : (
                                <div className="bg-blue-50 border border-blue-100 px-1.5 py-0.5 rounded text-[10px] font-bold text-blue-700 shrink-0">
                                  ISO
                                </div>
                              )}
                            </div>

                            {cert.description && (
                              <p className="text-xs text-gray-500 leading-relaxed line-clamp-2">
                                {cert.description}
                              </p>
                            )}

                            {cert.issuedBy && (
                              <span className="inline-block mt-2 text-[10px] bg-slate-200/60 text-slate-700 px-2 py-0.5 rounded font-medium">
                                Issued by {cert.issuedBy}
                              </span>
                            )}
                          </div>

                          {cert.certificateNo && (
                            <div className="mt-4 pt-2.5 border-t border-slate-200 flex items-center justify-between text-xs font-mono text-gray-500">
                              <span className="truncate max-w-[170px]" title={cert.certificateNo}>
                                {cert.certificateNo}
                              </span>
                              <button
                                onClick={() => handleCopyCertNo(cert.certificateNo, cert.id)}
                                className="p-1 hover:bg-slate-200/80 rounded text-gray-500 transition-colors"
                                title="Copy Certificate No"
                              >
                                {copiedCertId === cert.id ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {stringCerts.map((c: string, idx: number) => (
                        <span
                          key={idx}
                          className="bg-slate-100 text-gray-800 text-xs font-bold px-3 py-1.5 rounded-lg border border-gray-200 flex items-center gap-1.5"
                        >
                          <Award className="w-3.5 h-3.5 text-blue-600" />
                          {c}
                        </span>
                      ))}
                    </div>
                  )}
                </section>
              )}

{/* ========================================================= */}
{/* 12. PRODUCTS TAB                                           */}
{/* ========================================================= */}
{productCount > 0 && (
  <section className="bg-white p-4 sm:rounded-2xl border border-gray-200 shadow-sm mt-2 sm:mt-4 space-y-4">
    <h2 className="text-sm sm:text-base font-extrabold text-gray-900 uppercase tracking-wider">
      Product Catalog ({productCount})
    </h2>

    <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4">
      {productsList.map((product: any, index: number) => {
        const enrichedProduct = {
          ...product,
          minPrice: Number(product.minPrice) || 0,
          maxPrice: Number(product.maxPrice) || 0,
          moq: product.moq ?? "",
          images: Array.isArray(product.images) ? product.images : [],
          manufacturer: {
            ...manufacturer,
            ...(product.manufacturer || {}),
          },
        };

        return (
          <ProductCard
            key={product.id}
            product={enrichedProduct}
            preload={index === 0}
          />
        );
      })}
    </div>
    {productsList.length < productCount && (
      <div className="text-center pt-1">
        <button
          type="button"
          onClick={loadMoreProducts}
          disabled={isLoadingProducts}
          className="px-5 py-2.5 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 disabled:opacity-60 text-xs font-bold text-gray-700"
        >
          {isLoadingProducts ? "Loading products..." : `Load more products (${productCount - productsList.length} remaining)`}
        </button>
      </div>
    )}
  </section>
)}

          {/* ========================================================= */}
            {/* 9. REVIEWS SECTION & COLLAPSIBLE REVIEW FORM               */}
            {/* ========================================================= */}
            <section className="bg-white p-4 sm:p-6 sm:rounded-2xl border border-gray-200 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
                <div className="flex items-center gap-2">
                  <h2 className="text-base sm:text-lg font-bold text-gray-900">Buyer Reviews</h2>
                  <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                    Verified Purchases
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setIsReviewFormOpen((prev) => !prev);
                    setReviewSuccess(false);
                    setReviewError(null);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition flex items-center gap-1.5"
                >
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                  {isReviewFormOpen ? "Close" : "Write a Review"}
                </button>
              </div>

              {/* Collapsible Write a Review Form (Hidden by default) */}
              {isReviewFormOpen && (
                <form
                  onSubmit={handleSubmitReview}
                  className="bg-slate-50 p-3.5 sm:p-4 rounded-xl border border-slate-200 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      <span className="text-xs font-semibold text-gray-700 mr-1">Your Rating:</span>
                      {[1, 2, 3, 4, 5].map((star) => {
                        const active = (hoverRating || userRating) >= star;
                        return (
                          <button
                            key={star}
                            type="button"
                            onClick={() => setUserRating(star)}
                            onMouseEnter={() => setHoverRating(star)}
                            onMouseLeave={() => setHoverRating(0)}
                            className="p-0.5 focus:outline-none transition-transform hover:scale-110"
                            aria-label={`Rate ${star} stars`}
                          >
                            <Star
                              className={`w-5 h-5 ${
                                active ? "fill-amber-400 text-amber-400" : "text-gray-300"
                              }`}
                            />
                          </button>
                        );
                      })}
                      <span className="text-xs font-bold text-gray-700 ml-1">
                        {hoverRating || userRating}/5
                      </span>
                    </div>

                    <span className="text-[11px] text-gray-400">Comment is optional</span>
                  </div>

                  <textarea
                    rows={2}
                    value={userComment}
                    onChange={(e) => setUserComment(e.target.value)}
                    placeholder="Write your feedback on product quality, communication, or delivery..."
                    className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-xs text-gray-800 placeholder-gray-400 focus:border-[#FF5500] focus:outline-none"
                  />

                  {reviewError && <p className="text-xs font-medium text-red-600">{reviewError}</p>}

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setIsReviewFormOpen(false)}
                      className="px-3 py-1.5 rounded-lg border border-gray-300 bg-white text-gray-700 font-semibold text-xs hover:bg-gray-50 transition"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmittingReview}
                      className="px-4 py-1.5 rounded-lg bg-[#FF5500] hover:bg-orange-600 disabled:opacity-50 text-white font-bold text-xs transition flex items-center gap-1.5 shadow-xs"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {isSubmittingReview ? "Submitting..." : "Submit Review"}
                    </button>
                  </div>
                </form>
              )}

              {reviewSuccess && (
                <p className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-lg">
                  Thank you! Your review has been posted.
                </p>
              )}

              {reviewStats.reviewCount > 0 ? (
                <>
                  {/* Rating Summary Bar */}
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-slate-50 px-4 py-3 rounded-xl border border-slate-200">
                    <div className="flex items-center gap-3">
                      <span className="text-2xl sm:text-3xl font-extrabold text-gray-900">
                        {reviewStats.avgRating.toFixed(1)}
                      </span>
                      <div>
                        <div className="flex items-center gap-0.5 text-amber-400">
                          {[...Array(5)].map((_, i) => (
                            <Star
                              key={i}
                              className={`w-4 h-4 ${
                                i < Math.round(reviewStats.avgRating) ? "fill-amber-400" : "text-gray-300"
                              }`}
                            />
                          ))}
                        </div>
                        <span className="text-[11px] text-gray-500 font-medium block">
                          {reviewStats.reviewCount} total rating(s)
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-4 text-xs font-semibold text-gray-700">
                      {reviewStats.avgService > 0 && (
                        <div>
                          Service: <span className="text-gray-900 font-bold">{reviewStats.avgService.toFixed(1)}</span>
                        </div>
                      )}
                      {reviewStats.avgShipping > 0 && (
                        <div>
                          Shipping: <span className="text-gray-900 font-bold">{reviewStats.avgShipping.toFixed(1)}</span>
                        </div>
                      )}
                      {reviewStats.avgQuality > 0 && (
                        <div>
                          Quality: <span className="text-gray-900 font-bold">{reviewStats.avgQuality.toFixed(1)}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Review Cards: Max 3 shown unless expanded; star-only reviews use compact 1-line row */}
                  <div className="space-y-2">
                    {(showAllReviews ? reviewsList : reviewsList.slice(0, 3)).map((rev: any) => {
                      const commentText = (rev.comment || rev.reviewText || "").trim();
                      const hasComment = commentText.length > 0;

                      if (!hasComment) {
                        return (
                          <div
                            key={rev.id}
                            className="px-3 py-2 rounded-lg border border-gray-100 bg-slate-50/60 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <div className="w-5 h-5 rounded-full bg-slate-200 text-slate-700 font-bold flex items-center justify-center text-[10px] shrink-0">
                                {rev.buyer?.name?.charAt(0) || "B"}
                              </div>
                              <span className="font-semibold text-gray-900 truncate">
                                {rev.buyer?.name || "Verified Buyer"}
                              </span>
                              <div className="flex items-center gap-0.5 text-amber-400 shrink-0">
                                {[...Array(5)].map((_, i) => (
                                  <Star
                                    key={i}
                                    className={`w-3 h-3 ${i < rev.rating ? "fill-amber-400" : "text-gray-200"}`}
                                  />
                                ))}
                              </div>
                            </div>
                            <span className="text-gray-400 text-[10px] shrink-0">
                              {new Date(rev.createdAt).toLocaleDateString()}
                            </span>
                          </div>
                        );
                      }

                      return (
                        <div
                          key={rev.id}
                          className="p-3 rounded-xl border border-gray-100 bg-white space-y-1 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <div className="w-6 h-6 rounded-full bg-slate-200 text-slate-700 font-bold flex items-center justify-center text-[10px] shrink-0">
                                {rev.buyer?.name?.charAt(0) || "B"}
                              </div>
                              <span className="font-semibold text-gray-900 truncate">
                                {rev.buyer?.name || "Verified Buyer"}
                              </span>
                              <div className="flex items-center gap-0.5 text-amber-400 shrink-0">
                                {[...Array(5)].map((_, i) => (
                                  <Star
                                    key={i}
                                    className={`w-3 h-3 ${i < rev.rating ? "fill-amber-400" : "text-gray-200"}`}
                                  />
                                ))}
                              </div>
                            </div>
                            <span className="text-gray-400 text-[10px] shrink-0">
                              {new Date(rev.createdAt).toLocaleDateString()}
                            </span>
                          </div>

                          <p className="text-gray-700 leading-relaxed pl-8">{commentText}</p>
                        </div>
                      );
                    })}
                  </div>

                  {/* Show More / Show Less Button */}
                  {reviewCount > 3 && (
                    <div className="pt-1 text-center">
                      <button
                        type="button"
                        onClick={() => {
                          if (!showAllReviews) {
                            setShowAllReviews(true);
                            if (reviewsList.length < reviewCount) loadMoreReviews();
                          } else if (reviewsList.length < reviewCount) {
                            loadMoreReviews();
                          } else {
                            setShowAllReviews(false);
                          }
                        }}
                        disabled={isLoadingReviews}
                        className="w-full sm:w-auto px-4 py-2 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 disabled:opacity-60 text-xs font-bold text-gray-700 transition"
                      >
                        {isLoadingReviews
                          ? "Loading reviews..."
                          : showAllReviews
                            ? reviewsList.length < reviewCount
                              ? `Load more reviews (${reviewCount - reviewsList.length} remaining)`
                              : "Show fewer reviews"
                            : `Show more reviews (${reviewCount - 3} more)`}
                      </button>
                    </div>
                  )}
                </>
              ) : (
                !isReviewFormOpen && (
                  <p className="text-xs text-gray-500 text-center py-3">
                    No reviews yet. Click <span className="font-semibold text-gray-800">Write a Review</span> to share your feedback.
                  </p>
                )
              )}
            </section>
          </div>
        )}
      </div>

      {/* ========================================================= */}
      {/* 13. FIXED MOBILE ACTION BAR                                */}
      {/* ========================================================= */}
      <aside className="lg:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 px-3 py-2 z-40 shadow-lg flex items-center gap-2">
        <button
          onClick={() => setActiveTab("products")}
          className="flex flex-col items-center justify-center px-3 py-1 text-gray-700 hover:text-gray-900 shrink-0"
        >
          <Layers className="w-5 h-5" />
          <span className="text-[10px] font-bold mt-0.5">Categories</span>
        </button>

        <button
          onClick={handleChatNow}
          className="flex-1 py-2.5 px-3 rounded-full border border-gray-300 font-bold text-xs text-gray-800 hover:bg-gray-50 transition flex items-center justify-center gap-1.5 shadow-sm"
        >
          <MessageSquare className="w-4 h-4 text-blue-600" />
          Chat now
        </button>

        <button
          onClick={() => handleOpenInquiry()}
          className="flex-1 py-2.5 px-3 rounded-full bg-[#FF5500] hover:bg-orange-600 text-white font-bold text-xs transition flex items-center justify-center gap-1.5 shadow-md"
        >
          <Send className="w-4 h-4" />
          Send inquiry
        </button>
      </aside>

      {/* INQUIRY MODAL */}
      {isInquiryOpen && (
        <InquiryModal
          manufacturer={manufacturer}
          product={selectedProductForInquiry}
          onClose={() => setIsInquiryOpen(false)}
        />
      )}
    </div>
  );
}