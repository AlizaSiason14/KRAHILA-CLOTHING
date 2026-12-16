import { useState } from "react"
import { getImageUrl } from "../store"
import { Product } from "../types"

export function ProductGallery({
  product,
  imageClassName,
}: {
  product: Pick<Product, "name" | "image" | "images">
  imageClassName: string
}) {
  const [selected, setSelected] = useState<string | null>(null)
  const pictures = [...new Set([product.image, ...(product.images || [])])]
  const active =
    selected && pictures.includes(selected) ? selected : product.image
  return (
    <div>
      <img
        src={getImageUrl(active)}
        className={imageClassName}
        alt={product.name}
      />
      {pictures.length > 1 && (
        <div
          className="mt-2 flex flex-wrap gap-2"
          role="group"
          aria-label="Product pictures"
        >
          {pictures.map((picture, index) => (
            <button
              type="button"
              key={picture}
              aria-label={`View picture ${index + 1}`}
              aria-pressed={picture === active}
              className={`overflow-hidden rounded border p-0.5 ${
                picture === active
                  ? "border-[#006b47] ring-1 ring-[#006b47]"
                  : "border-[#e2e2df]"
              }`}
              onClick={() => setSelected(picture)}
            >
              <img
                src={getImageUrl(picture)}
                alt=""
                className="size-12 rounded object-cover"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
