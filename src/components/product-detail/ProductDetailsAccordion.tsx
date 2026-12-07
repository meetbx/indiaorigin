"use client";

import React, { useState } from "react";
import { ChevronDown } from "lucide-react";
import {
  ProductDetailsRenderer,
  type DetailBlock,
} from "@/components/product-detail/ProductDetailsRenderer";

interface ProductDetailsAccordionProps {
  blocks: DetailBlock[];
  defaultOpen?: boolean;
}

export default function ProductDetailsAccordion({
  blocks,
  defaultOpen = false,
}: ProductDetailsAccordionProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  if (!Array.isArray(blocks) || blocks.length === 0) {
    return null;
  }

  return (
    <div className="rounded-2xl border border-slate-200/70 bg-white p-5 shadow-2xs">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        className="flex w-full items-center justify-between text-left cursor-pointer"
      >
        <div>
          <h3 className="font-bold text-slate-900 text-xs uppercase tracking-wider">
            Product details
          </h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {isOpen ? "Hide extended product description & media" : "Expand product description, highlights & media"}
          </p>
        </div>
        <ChevronDown
          className={`w-4 h-4 text-slate-500 transition-transform duration-200 ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </button>

      {isOpen && (
        <div className="mt-4 pt-4 border-t border-slate-100">
          <ProductDetailsRenderer blocks={blocks} />
        </div>
      )}
    </div>
  );
}