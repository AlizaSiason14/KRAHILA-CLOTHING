import { FormEvent, useEffect, useRef, useState } from "react"
import { Product } from "../types"
import { Field } from "./ui"

const sizes = ["XS", "S", "M", "L", "XL"]
const colorNames: Record<string, string> = {
  "#006b47": "Emerald Green",
  "#111111": "Black",
  "#ffffff": "Chalk White",
  "#3c3b6e": "Indigo",
  "#db7800": "Camel Tan",
}

interface PictureSettings {
  maximumDimension: number
  quality: number
  maximumBytes: number
}

interface PreparedPicture {
  original: File
  url: string
  width: number
  height: number
  bytes: number
}

async function readPicture(
  file: File,
  settings: PictureSettings,
): Promise<PreparedPicture> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    throw new Error(`${file.name}: choose a JPG, JPEG, PNG, or WebP image.`)
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error(
      `${file.name}: the original image exceeds the 10 MB upload limit.`,
    )
  }
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new Error(
      `${file.name}: this image could not be decoded. Export it as JPG, PNG, or WebP and retry.`,
    )
  }
  try {
    const canvas = document.createElement("canvas")
    const context = canvas.getContext("2d")
    if (!context) throw new Error("Unable to prepare this picture.")
    for (
      let maximumDimension = settings.maximumDimension;
      maximumDimension >= 256;
      maximumDimension = Math.floor(maximumDimension * 0.8)
    ) {
      const scale = Math.min(
        1,
        maximumDimension / Math.max(bitmap.width, bitmap.height),
      )
      canvas.width = Math.max(1, Math.round(bitmap.width * scale))
      canvas.height = Math.max(1, Math.round(bitmap.height * scale))
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      const url = canvas.toDataURL("image/webp", settings.quality / 100)
      const bytes = Math.floor(((url.length - url.indexOf(",") - 1) * 3) / 4)
      if (bytes <= settings.maximumBytes)
        return {
          original: file,
          url,
          width: canvas.width,
          height: canvas.height,
          bytes,
        }
    }
    throw new Error(
      `${file.name}: unable to fit the selected file-size limit. Choose a lower quality setting.`,
    )
  } finally {
    bitmap.close()
  }
}

export function AddProductModal({
  categories,
  currencySymbol,
  onClose,
  onAdd,
}: {
  categories: string[]
  currencySymbol: string
  onClose: () => void
  onAdd: (product: Omit<Product, "id">, stockPerSize: number) => Promise<void>
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const nameRef = useRef<HTMLInputElement>(null)
  const processingRef = useRef(false)
  const [name, setName] = useState("")
  const [category, setCategory] = useState(
    categories.includes("Outerwear") ? "Outerwear" : categories[0] || "",
  )
  const [price, setPrice] = useState("")
  const [stock, setStock] = useState("25")
  const [color, setColor] = useState("#006b47")
  const [selectedSizes, setSelectedSizes] = useState(["M"])
  const [material, setMaterial] = useState("100% Organic Cotton")
  const [pictures, setPictures] = useState<PreparedPicture[]>([])
  const [pictureSettings, setPictureSettings] = useState<PictureSettings>({
    maximumDimension: 1600,
    quality: 85,
    maximumBytes: 350 * 1024,
  })
  const [previewIndex, setPreviewIndex] = useState<number | null>(null)
  const [processing, setProcessing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    const dialog = dialogRef.current
    const previousFocus = document.activeElement as HTMLElement | null
    const previousOverflow = document.body.style.overflow
    dialog?.showModal()
    nameRef.current?.focus()
    document.body.style.overflow = "hidden"
    return () => {
      dialog?.close()
      document.body.style.overflow = previousOverflow
      previousFocus?.focus()
    }
  }, [])

  async function addPictures(files: File[]) {
    if (processingRef.current) return
    if (pictures.length + files.length > 5) {
      setError("You can add up to five pictures per product.")
      return
    }
    processingRef.current = true
    setProcessing(true)
    setError("")
    try {
      const uploaded = await Promise.all(
        files.map((file) => readPicture(file, pictureSettings)),
      )
      setPictures((current) => [
        ...current,
        ...uploaded.filter(
          (picture) =>
            !current.some((existing) => existing.url === picture.url),
        ),
      ])
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Unable to load the selected pictures.",
      )
    } finally {
      processingRef.current = false
      setProcessing(false)
    }
  }

  async function changePictureSettings(nextSettings: PictureSettings) {
    if (processingRef.current) return
    processingRef.current = true
    setProcessing(true)
    setError("")
    try {
      const prepared = await Promise.all(
        pictures.map((picture) => readPicture(picture.original, nextSettings)),
      )
      setPictures(prepared)
      setPictureSettings(nextSettings)
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Unable to prepare the selected pictures.",
      )
    } finally {
      processingRef.current = false
      setProcessing(false)
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (processingRef.current) return
    const amount = Number(price)
    const quantity = Number(stock)
    if (!name.trim()) {
      setError("Enter the product name.")
      return
    }
    if (!category) {
      setError("Choose a product category.")
      return
    }
    if (!price.trim() || !Number.isSafeInteger(Math.round(amount * 100)) || amount < 0) {
      setError("Enter a valid price of zero or more.")
      return
    }
    if (!Number.isSafeInteger(quantity) || quantity < 0 || !stock.trim()) {
      setError("Stock must be a nonnegative whole number.")
      return
    }
    if (!selectedSizes.length) {
      setError("Select at least one available size.")
      return
    }
    if (!/^#[0-9a-f]{6}$/i.test(color)) {
      setError("Enter a color using six hexadecimal digits, such as #006B47.")
      return
    }
    processingRef.current = true
    setSaving(true)
    try {
      await onAdd(
        {
          name: name.trim(),
          category,
          price: Math.round(amount * 100) / 100,
          skuPrefix: `TL-${category.slice(0, 2).toUpperCase()}`,
          material: material.trim(),
          description: "",
          image: pictures[0]?.url || "b3cb1.png",
          images: pictures.map((picture) => picture.url),
          colorHex: color.toLowerCase(),
          sizes: sizes.filter((size) => selectedSizes.includes(size)),
          colors: [colorNames[color.toLowerCase()] || color.toUpperCase()],
        },
        quantity,
      )
      onClose()
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Unable to save the product.",
      )
    } finally {
      processingRef.current = false
      setSaving(false)
    }
  }

  const stockStatus =
    Number(stock) === 0
      ? "Out of Stock"
      : Number(stock) < 20
        ? "Low Stock"
        : "In Stock"

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="add-product-title"
      aria-describedby="add-product-description"
      onCancel={(event) => {
        event.preventDefault()
        if (!saving) onClose()
      }}
      className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-[620px] overflow-y-auto rounded-2xl border border-[#e2e2df] bg-white p-6 text-[#111] shadow-2xl backdrop:bg-black/40"
    >
      <div className="mb-5 flex items-start justify-between gap-4">
        <div>
          <h2 id="add-product-title" className="text-xl font-semibold">
            Add Product
          </h2>
          <p id="add-product-description" className="mt-1 text-xs text-[#777]">
            Create a new item in the product catalog.
          </p>
        </div>
        <button
          type="button"
          aria-label="Close add product"
          className="grid size-8 shrink-0 place-items-center rounded-md hover:bg-[#f5f5f4]"
          disabled={saving}
          onClick={onClose}
        >
          ×
        </button>
      </div>
      <form onSubmit={submit}>
        <Field label="Product Name">
          <input
            ref={nameRef}
            className="input h-10"
            required
            maxLength={200}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="e.g. Tailored Linen Blazer"
          />
        </Field>
        <div className="grid gap-x-4 sm:grid-cols-2">
          <Field label="Category">
            <select
              aria-label="New product category"
              className="input h-10"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              required
            >
              {categories.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </Field>
          <Field label={`Price (${currencySymbol})`}>
            <input
              className="input h-10"
              type="number"
              min="0"
              step="0.01"
              required
              placeholder="0.00"
              value={price}
              onChange={(event) => setPrice(event.target.value)}
            />
          </Field>
          <Field label="Stock Status">
            <select
              aria-label="Stock Status"
              className="input h-10"
              value={stockStatus}
              onChange={(event) =>
                setStock(
                  event.target.value === "Out of Stock"
                    ? "0"
                    : event.target.value === "Low Stock"
                      ? "5"
                      : "25",
                )
              }
            >
              <option>In Stock</option>
              <option>Low Stock</option>
              <option>Out of Stock</option>
            </select>
          </Field>
          <Field label="Product Color">
            <div className="input flex h-10 items-center gap-2">
              <input
                aria-label="Pick product color"
                type="color"
                className="h-6 w-7 shrink-0 cursor-pointer border-0 bg-transparent"
                value={/^#[0-9a-f]{6}$/i.test(color) ? color : "#006b47"}
                onChange={(event) => setColor(event.target.value)}
              />
              <input
                aria-label="Product color hex"
                className="min-w-0 flex-1 bg-transparent outline-none"
                value={color}
                maxLength={7}
                onChange={(event) => setColor(event.target.value)}
              />
            </div>
          </Field>
          <Field label="Number of SKUs">
            <input
              className="input h-10 bg-[#fafafa]"
              type="number"
              value={selectedSizes.length}
              readOnly
            />
          </Field>
          <Field label="Initial stock per size">
            <input
              className="input h-10"
              type="number"
              min="0"
              step="1"
              required
              value={stock}
              onChange={(event) => setStock(event.target.value)}
            />
          </Field>
        </div>
        <fieldset className="mb-4">
          <legend className="mb-2 text-[10px] text-[#555552]">
            Available Sizes
          </legend>
          <div className="flex flex-wrap gap-2">
            {sizes.map((size) => (
              <label
                key={size}
                className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-xs ${
                  selectedSizes.includes(size)
                    ? "border-[#006b47] bg-[#e8f4ec]"
                    : "border-[#e2e2df]"
                }`}
              >
                <input
                  type="checkbox"
                  className="accent-[#006b47]"
                  checked={selectedSizes.includes(size)}
                  onChange={(event) =>
                    setSelectedSizes((current) =>
                      event.target.checked
                        ? [...current, size]
                        : current.filter((value) => value !== size),
                    )
                  }
                />
                {size}
              </label>
            ))}
          </div>
        </fieldset>
        <Field label="Material">
          <input
            className="input h-10"
            value={material}
            maxLength={300}
            onChange={(event) => setMaterial(event.target.value)}
          />
        </Field>
        <fieldset
          disabled={processing || saving}
          className="mb-4 rounded-lg border border-[#e2e2df] p-3"
        >
          <legend className="px-1 text-xs font-semibold">
            Picture settings
          </legend>
          <p id="picture-upload-rules" className="mb-3 text-xs text-[#555552]">
            JPG, JPEG, PNG, or WebP. Up to 5 pictures, 10 MB per original file.
            Pictures keep their proportions and are saved as WebP.
          </p>
          <div className="grid gap-x-3 sm:grid-cols-3">
            <Field label="Maximum image edge">
              <select
                className="input"
                aria-label="Maximum image edge"
                value={pictureSettings.maximumDimension}
                onChange={(event) =>
                  void changePictureSettings({
                    ...pictureSettings,
                    maximumDimension: Number(event.target.value),
                  })
                }
              >
                {[800, 1200, 1600, 2000].map((size) => (
                  <option key={size} value={size}>
                    {size} px
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Image quality">
              <select
                className="input"
                aria-label="Image quality"
                value={pictureSettings.quality}
                onChange={(event) =>
                  void changePictureSettings({
                    ...pictureSettings,
                    quality: Number(event.target.value),
                  })
                }
              >
                <option value={75}>75% · Smaller file</option>
                <option value={85}>85% · Recommended</option>
                <option value={95}>95% · Higher quality</option>
              </select>
            </Field>
            <Field label="Prepared file limit">
              <select
                className="input"
                aria-label="Prepared file limit"
                value={pictureSettings.maximumBytes}
                onChange={(event) =>
                  void changePictureSettings({
                    ...pictureSettings,
                    maximumBytes: Number(event.target.value),
                  })
                }
              >
                <option value={200 * 1024}>200 KB per picture</option>
                <option value={350 * 1024}>350 KB per picture</option>
              </select>
            </Field>
          </div>
          <p className="text-xs text-[#555552]">
            The image edge reduces automatically when needed to meet the
            file-size limit. Changing these settings updates the selected
            pictures from their originals.
          </p>
        </fieldset>
        <Field label="Product Pictures (optional)">
          <input
            className="input h-auto py-2"
            type="file"
            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
            aria-describedby="picture-upload-rules"
            multiple
            disabled={processing || saving || pictures.length >= 5}
            onChange={(event) => {
              const files = Array.from(event.target.files || [])
              event.target.value = ""
              void addPictures(files)
            }}
          />
        </Field>
        {(processing || saving) && (
          <p role="status" className="mb-3 text-xs">
            {saving ? "Saving product…" : "Preparing pictures…"}
          </p>
        )}
        {pictures.length > 0 && (
          <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {pictures.map((picture, index) => (
              <div
                key={picture.url}
                className="rounded-lg border border-[#e2e2df] p-2"
              >
                <img
                  src={picture.url}
                  className="h-24 w-full rounded object-cover"
                  alt={`Selected product picture ${index + 1}`}
                />
                <p className="mt-2 break-all text-[10px] text-[#555552]">
                  {picture.original.name}
                </p>
                <p className="text-[10px] text-[#555552]">
                  {picture.width} × {picture.height} px ·{" "}
                  {Math.ceil(picture.bytes / 1024)} KB WebP
                </p>
                <p className="text-[10px] text-[#777]">
                  Original {(picture.original.size / 1024 / 1024).toFixed(2)} MB
                </p>
                <button
                  type="button"
                  onClick={() => setPreviewIndex(index)}
                  className="mt-1 inline-block text-[10px] text-[#006b47] underline"
                >
                  View larger picture {index + 1}
                </button>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="text-[10px] text-[#006b47]"
                    disabled={processing || saving || index === 0}
                    onClick={() =>
                      setPictures((current) => [
                        picture,
                        ...current.filter((_, position) => position !== index),
                      ])
                    }
                  >
                    {index === 0 ? "Cover picture" : "Make cover"}
                  </button>
                  <button
                    type="button"
                    className="text-[10px] text-red-700"
                    disabled={processing || saving}
                    aria-label={`Remove picture ${index + 1}`}
                    onClick={() =>
                      setPictures((current) =>
                        current.filter((_, position) => position !== index),
                      )
                    }
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
        {previewIndex !== null && pictures[previewIndex] && (
          <figure className="mb-4 rounded-lg border border-[#e2e2df] p-3">
            <div className="mb-2 flex items-center justify-between text-xs">
              <figcaption>Picture {previewIndex + 1} preview</figcaption>
              <button type="button" onClick={() => setPreviewIndex(null)}>
                Close preview
              </button>
            </div>
            <img
              src={pictures[previewIndex].url}
              alt={`Larger product picture ${previewIndex + 1}`}
              className="max-h-[65vh] w-full rounded object-contain"
            />
          </figure>
        )}
        {error && (
          <p role="alert" className="mb-4 text-xs text-red-700">
            {error}
          </p>
        )}
        <div className="mt-5 flex justify-end gap-2 border-t border-[#e2e2df] pt-4">
          <button
            className="secondary px-4 py-3"
            type="button"
            disabled={saving}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            className="primary px-4 py-3"
            type="submit"
            disabled={processing || saving}
          >
            {saving ? "Saving…" : "Add to Catalog"}
          </button>
        </div>
      </form>
    </dialog>
  )
}
