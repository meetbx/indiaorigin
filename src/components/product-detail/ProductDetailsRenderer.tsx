import React from "react";

export interface DetailBlockItem {
  key?: string;
  label?: string;
  name?: string;
  value?: string;
  val?: string;
  text?: string;
  content?: string;
}

export interface DetailBlock {
  id?: string;
  type: string;
  content?: string;
  text?: string;
  title?: string;
  name?: string;
  value?: string;
  items?: Array<DetailBlockItem | string>;
  rows?: Array<DetailBlockItem | string>;
  url?: string;
  src?: string;
  image?: string;
  imageUrl?: string;
  alt?: string;
  caption?: string;
  [key: string]: unknown;
}

interface ProductDetailsRendererProps {
  blocks: DetailBlock[];
  variant?: "mobile" | "desktop";
}

export function ProductDetailsRenderer({
  blocks,
  variant = "mobile",
}: ProductDetailsRendererProps) {
  if (!Array.isArray(blocks) || blocks.length === 0) {
    return null;
  }

  const isDesktop = variant === "desktop";

  return (
    <div
      className={
        isDesktop
          ? "space-y-5 text-gray-800 max-w-4xl mx-auto"
          : "space-y-3.5 text-gray-800"
      }
    >
      {blocks.map((block, index) => {
        const blockId = block.id || `block-${index}`;

        switch (block.type) {
          case "heading":
          case "header":
          case "h2":
          case "h3": {
            const headingText = block.content || block.title || block.text;
            if (!headingText) return null;
            return (
              <h3
                key={blockId}
                className={
                  isDesktop
                    ? "text-base font-bold text-gray-900 pt-3 pb-1.5 border-b border-gray-100"
                    : "text-sm font-bold text-gray-900 pt-2 pb-1 border-b border-gray-100"
                }
              >
                {headingText}
              </h3>
            );
          }

          case "paragraph":
          case "text":
          case "description": {
            const textContent = block.content || block.text || block.value;
            if (!textContent) return null;
            return (
              <p
                key={blockId}
                className={
                  isDesktop
                    ? "text-sm text-gray-600 leading-relaxed"
                    : "text-xs text-gray-600 leading-relaxed"
                }
              >
                {textContent}
              </p>
            );
          }

          case "specifications_table":
          case "table":
          case "specs": {
            const tableTitle = block.title || block.name;
            const rawItems = block.items ?? block.rows ?? [];
            const items = Array.isArray(rawItems) ? rawItems : [];

            return (
              <div key={blockId} className="my-3 space-y-1.5">
                {tableTitle && (
                  <h4
                    className={
                      isDesktop
                        ? "text-sm font-semibold text-gray-900"
                        : "text-xs font-semibold text-gray-900"
                    }
                  >
                    {tableTitle}
                  </h4>
                )}
                <div className="border border-gray-100 rounded-lg overflow-hidden bg-gray-50/50">
                  <table
                    className={
                      isDesktop
                        ? "w-full text-sm text-left border-collapse"
                        : "w-full text-xs text-left border-collapse"
                    }
                  >
                    <tbody>
                      {items.map((item, idx) => {
                        const isObj = typeof item === "object" && item !== null;
                        const keyName = isObj
                          ? item.key || item.label || item.name || ""
                          : "";
                        const valName = isObj
                          ? item.value ?? item.val ?? item.text ?? item.content ?? ""
                          : String(item ?? "");

                        return (
                          <tr
                            key={idx}
                            className={
                              idx % 2 === 0 ? "bg-white" : "bg-gray-50/80"
                            }
                          >
                            <td className="py-2 px-3 font-medium text-gray-500 w-1/3 border-r border-gray-100">
                              {keyName}
                            </td>
                            <td className="py-2 px-3 text-gray-800 font-medium">
                              {valName}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          }

          case "bullet_list":
          case "list": {
            const rawItems = block.items ?? [];
            const listItems = Array.isArray(rawItems) ? rawItems : [];

            return (
              <ul
                key={blockId}
                className={
                  isDesktop
                    ? "list-disc list-inside space-y-1.5 text-sm text-gray-600 pl-1"
                    : "list-disc list-inside space-y-1 text-xs text-gray-600 pl-1"
                }
              >
                {listItems.map((item, idx) => (
                  <li key={idx}>
                    {typeof item === "string"
                      ? item
                      : item?.text || item?.content || item?.value || ""}
                  </li>
                ))}
              </ul>
            );
          }

          case "image":
          case "banner": {
            const rawUrl =
              block.url || block.src || block.image || block.imageUrl;
            const imageUrl = typeof rawUrl === "string" ? rawUrl : "";
            if (!imageUrl) return null;

            const altText =
              typeof block.alt === "string" && block.alt.trim()
                ? block.alt
                : typeof block.caption === "string" && block.caption.trim()
                ? block.caption
                : "Product Detail Image";

            return (
              <div
                key={blockId}
                className={
                  isDesktop
                    ? "my-4 mx-auto w-full max-w-3xl rounded-xl overflow-hidden border border-gray-100 bg-white shadow-sm"
                    : "w-full my-3 rounded-xl overflow-hidden border border-gray-100 bg-white shadow-sm"
                }
              >
                <img
                  src={imageUrl}
                  alt={altText}
                  loading="lazy"
                  decoding="async"
                  className={
                    isDesktop
                      ? "w-auto max-w-full max-h-[680px] h-auto object-contain mx-auto block"
                      : "w-full h-auto object-contain block rounded-xl"
                  }
                />
                {block.caption && (
                  <p className="text-center text-xs text-gray-500 py-1.5 px-3 italic bg-gray-50/50">
                    {block.caption}
                  </p>
                )}
              </div>
            );
          }

          case "divider":
          case "hr":
            return <hr key={blockId} className="border-gray-200 my-2" />;

          default:
            return null;
        }
      })}
    </div>
  );
}
