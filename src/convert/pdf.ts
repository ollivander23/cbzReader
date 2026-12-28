import { PDFDocument, type PDFImage } from 'pdf-lib'
import { BlobReader, Uint8ArrayWriter, ZipReader } from '@zip.js/zip.js'
import { baseName, comparePagePaths } from '../reader/core/naturalSort'

const IMAGE_RE = /\.(jpg|jpeg|jpe|jfif|jif|png|webp|gif|avif|bmp)$/i
const SKIP_RE = /(^|\/)(__MACOSX|\.DS_Store|Thumbs\.db)(\/|$)/i
// Only used to explain a "no-images" failure: page formats that look like scans
// but are not embedded directly, and archives nested inside the upload.
const OFF_WHITELIST_IMAGE_RE = /\.(tiff?|jxl|hei[cf]|jp2|psd)$/i
const NESTED_ARCHIVE_RE = /\.(cbz|zip|rar|7z)$/i
// A4 in PDF points (1/72 inch). Images are fitted without cropping.
const A4_WIDTH = 595.28
const A4_HEIGHT = 841.89
// Only used for formats PDF cannot embed natively (WebP, GIF, AVIF, BMP).
const TRANSCODE_QUALITY = 0.92
// Guard rails. A 5000 x 7500 page needs ~150 MB of RGBA before it is embedded,
// and a single page like that is enough to kill the tab, so oversized PNG pages
// are re-encoded once at a smaller size instead of being decoded at full size.
const MAX_ENTRY_BYTES = 96 * 1024 * 1024
const MAX_EMBED_PIXELS = 24_000_000
const DOWNSCALE_EDGE = 4096
// CSS pixels are defined at 96 DPI and PDF points are 1/72 inch, so one image
// pixel is 0.75pt. Without this an 1800px page became 25 inches wide on paper.
const PX_TO_PT = 72 / 96

export type ConvertReason =
  | 'not-zip'
  | 'encrypted'
  | 'no-images'
  | 'unreadable'
  | 'memory'
  | 'cancelled'
  | 'unknown'

export type PageSize = 'original' | 'a4'

/**
 * The step a failed conversion stopped at, reported for failures whose reason
 * is too coarse to act on: "memory" while reading an entry, decoding a page,
 * or writing the PDF each has a different remedy.
 */
export type ConvertStage =
  | 'entry-size'
  | 'entry-read'
  | 'decode'
  | 'encode'
  | 'document'
  | 'write'
  | 'other'

/**
 * Anonymous facts about the uploaded archive, attached to every failure that
 * happens after the central directory is read. Entry names never leave the
 * device; only extensions, counts and two booleans do.
 */
export interface ConvertDiagnostics {
  entries: number
  /** Entries whose name matches a supported page extension. */
  images: number
  /** Entries that survive the page filter (macOS sidecars and skips removed). */
  usable: number
  encrypted: number
  /** Top three extensions, e.g. "tif:120,zip:1". */
  ext: string
  /** The most common extension on its own, e.g. "tif". */
  top: string
  /** The most common archive extension inside the archive, e.g. "rar". */
  nested?: string
  imageLike: boolean
  nestedArchive: boolean
}

export class ConversionError extends Error {
  readonly reason: ConvertReason
  diagnostics?: ConvertDiagnostics
  /**
   * Where the run died. "memory" and "unknown" cover several very different
   * causes, and the fix differs, so the failing step is reported alongside.
   */
  stage?: ConvertStage
  /**
   * A fact the copy needs to be specific: the container that was found
   * ("rar", "7z"), the archive extension inside a collection ("rar"), or the
   * declared size of an oversized page.
   */
  detail?: string

  constructor(
    reason: ConvertReason,
    message: string,
    diagnostics?: ConvertDiagnostics,
    stage?: ConvertStage,
    detail?: string,
  ) {
    super(message)
    this.reason = reason
    this.diagnostics = diagnostics
    this.stage = stage
    this.detail = detail
  }
}

interface ZipEntry {
  filename: string
  directory: boolean
  encrypted?: boolean
  /** Declared by the central directory; used to reject absurd pages up front. */
  uncompressedSize?: number
  getData<T>(writer: Uint8ArrayWriter): Promise<T>
}

export interface ConvertOptions {
  pageSize: PageSize
  signal?: AbortSignal
  onProgress?: (done: number, total: number) => void
}

export interface ConvertResult {
  blob: Blob
  pages: number
  /** Pages that could not be decoded and were left out of the PDF. */
  skipped: number
}

function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.')
  return dot === -1 ? '' : name.slice(dot + 1).toLowerCase()
}

function notZipMessage(fileName: string): string {
  const ext = extensionOf(fileName)
  if (ext === 'cbr' || ext === 'rar') {
    return 'CBR (RAR) archives are not supported. Renaming a .cbr to .cbz does not help, because the container inside is still RAR. Convert the pages to a real CBZ first, then convert that archive to PDF.'
  }
  if (ext === 'cb7' || ext === '7z') {
    return 'CB7 (7z) archives are not supported. Extract the page images, re-pack them as a CBZ, then convert that archive to PDF.'
  }
  return 'This file is not a readable CBZ or ZIP archive. If it came from a CBR (RAR) or CB7 (7z) file, convert it to CBZ first.'
}

// The three most common extensions in the archive, e.g. "tif:120,zip:1".
// Extensions alone explain most "no images" reports without shipping names.
function topExtension(entries: ZipEntry[], pattern?: RegExp): string {
  const counts = new Map<string, number>()
  for (const entry of entries) {
    if (entry.directory) continue
    if (pattern && !pattern.test(entry.filename)) continue
    const ext = extensionOf(baseName(entry.filename))
    if (ext) counts.set(ext, (counts.get(ext) ?? 0) + 1)
  }
  let best = ''
  let bestCount = 0
  for (const [ext, count] of counts) {
    if (count > bestCount) {
      best = ext
      bestCount = count
    }
  }
  return best
}

/**
 * Identified by the first bytes, not by the name: a CBR renamed to .cbz must
 * still be reported as RAR, and that is what the message then says.
 */
async function containerKind(file: Blob): Promise<'rar' | '7z' | 'other'> {
  try {
    const head = new Uint8Array(await file.slice(0, 8).arrayBuffer())
    if (head[0] === 0x52 && head[1] === 0x61 && head[2] === 0x72 && head[3] === 0x21) return 'rar'
    if (head[0] === 0x37 && head[1] === 0x7a && head[2] === 0xbc && head[3] === 0xaf) return '7z'
  } catch {
    // An unreadable head is reported as an unknown container.
  }
  return 'other'
}

function extensionSummary(entries: ZipEntry[]): string {
  const counts = new Map<string, number>()
  for (const entry of entries) {
    if (entry.directory) continue
    const ext = extensionOf(baseName(entry.filename))
    const key = ext ? ext.slice(0, 8) : 'none'
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return [...counts]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([ext, count]) => `${ext}:${count}`)
    .join(',')
}

function sniff(bytes: Uint8Array): 'jpeg' | 'png' | 'other' {
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpeg'
  if (
    bytes.length > 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return 'png'
  }
  return 'other'
}

// Reads the PNG IHDR chunk, so an oversized page can be re-encoded before the
// PDF library decodes it at full resolution.
function pngSize(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 24) return null
  if (bytes[12] !== 0x49 || bytes[13] !== 0x48 || bytes[14] !== 0x44 || bytes[15] !== 0x52) return null
  const read = (offset: number): number => {
    const value =
      (bytes[offset] << 24) |
      (bytes[offset + 1] << 16) |
      (bytes[offset + 2] << 8) |
      bytes[offset + 3]
    return value >>> 0
  }
  const width = read(16)
  const height = read(20)
  return width > 0 && height > 0 ? { width, height } : null
}

function isOutOfMemory(error: unknown): boolean {
  if (error instanceof RangeError) return true
  const message = error instanceof Error ? error.message : ''
  return /allocation failed|out of memory|cannot allocate|Array buffer allocation/i.test(message)
}

/** Orientation tag (0x0112) inside an APP1 Exif segment, 1 when absent. */
function tiffOrientation(view: DataView, base: number, limit: number): number {
  if (base + 8 > limit) return 1
  const order = view.getUint16(base)
  const little = order === 0x4949
  if (!little && order !== 0x4d4d) return 1
  if (view.getUint16(base + 2, little) !== 42) return 1
  const directory = base + view.getUint32(base + 4, little)
  if (directory + 2 > limit) return 1
  const count = view.getUint16(directory, little)
  for (let index = 0; index < count; index += 1) {
    const entry = directory + 2 + index * 12
    if (entry + 12 > limit) return 1
    if (view.getUint16(entry, little) !== 0x0112) continue
    // SHORT with count 1: the value sits in the first two bytes of the field.
    return view.getUint16(entry + 8, little) || 1
  }
  return 1
}

// Phones and scanners store rotation in EXIF instead of rotating pixels. The
// DCT stream is copied into the PDF untouched, and PDF viewers ignore EXIF, so
// such pages would come out sideways. Reading the tag lets those pages take the
// decode path, where createImageBitmap applies the orientation for us.
function jpegOrientation(bytes: Uint8Array): number {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return 1
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let position = 2
  while (position + 4 <= bytes.length) {
    if (bytes[position] !== 0xff) return 1
    const marker = bytes[position + 1]
    // Standalone markers carry no length field.
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      position += 2
      continue
    }
    // Start of scan: every metadata segment is behind us.
    if (marker === 0xda || marker === 0xd9) return 1
    const length = view.getUint16(position + 2)
    const start = position + 4
    const end = position + 2 + length
    if (length < 2 || end > bytes.length) return 1
    if (
      marker === 0xe1 &&
      end - start >= 6 &&
      bytes[start] === 0x45 &&
      bytes[start + 1] === 0x78 &&
      bytes[start + 2] === 0x69 &&
      bytes[start + 3] === 0x66 &&
      bytes[start + 4] === 0x00 &&
      bytes[start + 5] === 0x00
    ) {
      return tiffOrientation(view, start + 6, end)
    }
    position = end
  }
  return 1
}

// Only used for GIF/WebP/AVIF/BMP, oversized PNG pages, EXIF-rotated JPEG
// pages, and JPEG/PNG files the PDF library cannot read as-is. Upright JPEG
// pages that can be embedded directly never reach this path.
async function transcodeToJpeg(
  bytes: Uint8Array,
  maxEdge = Number.POSITIVE_INFINITY,
): Promise<{ data: Uint8Array; width: number; height: number }> {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(new Blob([bytes]))
  } catch {
    throw new ConversionError(
      'unknown',
      'One of the pages is not an image this browser can decode. Re-pack the archive with JPG or PNG pages.',
      undefined,
      'decode',
    )
  }

  if (!bitmap.width || !bitmap.height) {
    bitmap.close()
    throw new ConversionError(
      'unknown',
      'One of the pages has no pixel dimensions, so it cannot be placed on a PDF page.',
      undefined,
      'decode',
    )
  }

  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height))
  const width = Math.max(1, Math.round(bitmap.width * scale))
  const height = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) {
    bitmap.close()
    throw new ConversionError(
      'memory',
      'The browser ran out of memory while preparing a page.',
      undefined,
      'decode',
    )
  }
  // JPEG has no alpha channel: without a white base, transparent areas of a GIF
  // or WebP page come out black in the PDF.
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, width, height)
  context.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()

  const jpeg = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, 'image/jpeg', TRANSCODE_QUALITY)
  })
  canvas.width = 0
  canvas.height = 0

  if (!jpeg) {
    throw new ConversionError(
      'memory',
      'The browser could not encode a page. Very large pages can exhaust memory; try closing other tabs and converting again.',
      undefined,
      'encode',
    )
  }

  return { data: new Uint8Array(await jpeg.arrayBuffer()), width, height }
}

// A collection ("second packing") is opened one level, and only far enough to
// fill a batch: a ZIP with two hundred books inside must not be unzipped whole.
const MAX_NESTED_BOOKS = 20

/**
 * Detects a collection: a ZIP whose entries are CBZ/ZIP books instead of pages.
 * Browsers can open those inner archives, so they are unpacked one level here
 * instead of rejecting a file the visitor reasonably expects to work.
 *
 * Returns null for an ordinary comic, for a collection whose inner archives the
 * browser cannot read (RAR, 7z), or when the file cannot be opened at all — the
 * normal conversion path then reports the specific reason.
 */
export interface ExpandedCollection {
  /** The books found inside the collection, in archive order. */
  books: File[]
  /** Inner archives that were left alone (RAR, 7z, encrypted). */
  skipped: number
}

export async function expandNestedArchive(file: File): Promise<ExpandedCollection | null> {
  let reader: ZipReader<unknown>
  try {
    reader = new ZipReader(new BlobReader(file))
  } catch {
    return null
  }

  const usableEntry = (entry: ZipEntry): boolean =>
    !entry.directory &&
    !SKIP_RE.test(entry.filename) &&
    !baseName(entry.filename).startsWith('._') &&
    entry.uncompressedSize !== 0

  try {
    const entries = (await reader.getEntries()) as unknown as ZipEntry[]

    // A normal comic, or a collection that also carries pages: pages win.
    if (entries.some((entry) => usableEntry(entry) && IMAGE_RE.test(entry.filename))) return null

    const inner = entries.filter(
      (entry) => usableEntry(entry) && /\.(cbz|zip)$/i.test(entry.filename) && !entry.encrypted,
    )
    const otherArchives = entries.filter(
      (entry) => usableEntry(entry) && NESTED_ARCHIVE_RE.test(entry.filename),
    ).length
    if (inner.length === 0) return null

    const books: File[] = []
    for (const entry of inner.slice(0, MAX_NESTED_BOOKS)) {
      const bytes = await entry.getData<Uint8Array>(new Uint8ArrayWriter())
      books.push(new File([bytes], baseName(entry.filename), { type: 'application/zip' }))
    }
    if (books.length === 0) return null
    // RAR/7z, encrypted members and books past the cap are counted so the panel
    // can say they were left out instead of dropping them silently.
    return { books, skipped: Math.max(0, otherArchives - books.length) }
  } catch {
    return null
  } finally {
    await reader.close().catch(() => undefined)
  }
}

export async function convertCbzToPdf(
  file: File,
  options: ConvertOptions,
): Promise<ConvertResult> {
  // Filled in once the central directory is read; every later failure carries it.
  let archiveDiagnostics: ConvertDiagnostics | undefined
  const fail = (
    reason: ConvertReason,
    message: string,
    diagnostics: ConvertDiagnostics | undefined = archiveDiagnostics,
    stage?: ConvertStage,
    detail?: string,
  ): never => {
    throw new ConversionError(reason, message, diagnostics, stage, detail)
  }

  let reader: ZipReader<unknown>
  try {
    reader = new ZipReader(new BlobReader(file))
  } catch {
    return fail('not-zip', notZipMessage(file.name), undefined, undefined, await containerKind(file))
  }

  let entries: ZipEntry[]
  try {
    entries = (await reader.getEntries()) as unknown as ZipEntry[]
  } catch {
    await reader.close().catch(() => undefined)
    return fail('not-zip', notZipMessage(file.name), undefined, undefined, await containerKind(file))
  }

  // AppleDouble sidecars (._001.jpg) match the image extension and would ship as
  // garbage pages, so they are dropped here exactly as the reader drops them. A
  // zero-length entry is dropped for the same reason: it can only be a broken
  // page, and the reader already treats it as absent.
  const imageEntries = entries.filter(
    (entry) =>
      !entry.directory &&
      IMAGE_RE.test(entry.filename) &&
      !SKIP_RE.test(entry.filename) &&
      !baseName(entry.filename).startsWith('._') &&
      entry.uncompressedSize !== 0,
  )
  const encrypted = imageEntries.filter((entry) => entry.encrypted)

  archiveDiagnostics = {
    entries: entries.length,
    images: entries.filter((entry) => !entry.directory && IMAGE_RE.test(entry.filename)).length,
    usable: imageEntries.length,
    encrypted: entries.filter((entry) => !entry.directory && entry.encrypted).length,
    ext: extensionSummary(entries),
    top: topExtension(entries),
    nested: topExtension(entries, NESTED_ARCHIVE_RE) || undefined,
    imageLike: entries.some(
      (entry) => !entry.directory && OFF_WHITELIST_IMAGE_RE.test(entry.filename),
    ),
    nestedArchive: entries.some(
      (entry) => !entry.directory && NESTED_ARCHIVE_RE.test(entry.filename),
    ),
  }

  if (encrypted.length > 0) {
    await reader.close().catch(() => undefined)
    return fail(
      'encrypted',
      'This archive is password-protected. Remove the password and try again; encrypted pages cannot be converted.',
    )
  }

  // Same order the reader uses, so a PDF page number and a reader page number
  // mean the same thing in a multi-chapter archive.
  const pages = imageEntries.sort((a, b) => comparePagePaths(a.filename, b.filename))

  if (pages.length === 0) {
    await reader.close().catch(() => undefined)
    return fail(
      'no-images',
      `No page images were found in this archive. It contains ${entries.length} entr${entries.length === 1 ? 'y' : 'ies'}, but none of them are JPG, PNG, WebP, GIF, AVIF or BMP files.`,
      undefined,
      undefined,
      archiveDiagnostics?.nested,
    )
  }

  const total = pages.length
  options.onProgress?.(0, total)

  let pdf: PDFDocument
  try {
    pdf = await PDFDocument.create()
  } catch (error) {
    await reader.close().catch(() => undefined)
    return fail(
      isOutOfMemory(error) ? 'memory' : 'unknown',
      'The PDF document could not be created. Close other tabs and try again.',
      archiveDiagnostics,
      'document',
    )
  }

  let skipped = 0
  const skipPage = (position: number): void => {
    skipped += 1
    options.onProgress?.(position, total)
  }

  try {
    for (let index = 0; index < pages.length; index += 1) {
      if (options.signal?.aborted) {
        throw new ConversionError('cancelled', 'Conversion cancelled.')
      }

      const entry = pages[index]
      const declaredSize = typeof entry.uncompressedSize === 'number' ? entry.uncompressedSize : 0
      if (declaredSize > MAX_ENTRY_BYTES) {
        throw new ConversionError(
          'memory',
          `Page ${index + 1} ("${entry.filename}") claims ${Math.round(declaredSize / (1024 * 1024))} MB uncompressed, which is too large to embed in a browser tab. Split the archive, or use a desktop converter.`,
          undefined,
          'entry-size',
          String(Math.round(declaredSize / (1024 * 1024))),
        )
      }

      let bytes: Uint8Array
      try {
        bytes = await entry.getData<Uint8Array>(new Uint8ArrayWriter())
      } catch (error) {
        if (isOutOfMemory(error)) {
          throw new ConversionError(
            'memory',
            `Page ${index + 1} of "${entry.filename}" could not be read: the browser ran out of memory.`,
            undefined,
            'entry-read',
          )
        }
        // A damaged entry belongs to this page only; the rest of the book still
        // converts, and the caller reports how many pages were left out.
        skipPage(index + 1)
        continue
      }

      // The declared size can lie (or be missing); check what actually arrived.
      if (bytes.length > MAX_ENTRY_BYTES) {
        throw new ConversionError(
          'memory',
          `Page ${index + 1} ("${entry.filename}") is ${Math.round(bytes.length / (1024 * 1024))} MB, which is too large to embed in a browser tab. Split the archive, or use a desktop converter.`,
          undefined,
          'entry-size',
          String(Math.round(bytes.length / (1024 * 1024))),
        )
      }

      let image: PDFImage
      try {
        const kind = sniff(bytes)
        if (kind === 'jpeg' && jpegOrientation(bytes) === 1) {
          // Embedded as-is: the JPEG bitstream goes straight into the PDF.
          image = await pdf.embedJpg(bytes)
        } else if (kind === 'jpeg') {
          // EXIF-rotated page: decode once so the pixels are upright.
          const transcoded = await transcodeToJpeg(bytes)
          image = await pdf.embedJpg(transcoded.data)
        } else if (kind === 'png') {
          const size = pngSize(bytes)
          if (size && size.width * size.height > MAX_EMBED_PIXELS) {
            // One re-encode at a bounded size, instead of letting the PDF
            // library decode a 37-megapixel page at full resolution.
            const transcoded = await transcodeToJpeg(bytes, DOWNSCALE_EDGE)
            image = await pdf.embedJpg(transcoded.data)
          } else {
            image = await pdf.embedPng(bytes)
          }
        } else {
          const transcoded = await transcodeToJpeg(bytes)
          image = await pdf.embedJpg(transcoded.data)
        }
      } catch (error) {
        // Transcode failures are this page's own problem (undecodable data), so
        // they are skipped; only real memory pressure aborts the whole run.
        if (error instanceof ConversionError) {
          if (error.reason === 'memory') throw error
          skipPage(index + 1)
          continue
        }
        if (isOutOfMemory(error)) {
          throw new ConversionError(
            'memory',
            `The browser ran out of memory on page ${index + 1}. Try a smaller archive or close other tabs.`,
            undefined,
            'decode',
          )
        }
        // A JPEG the library cannot parse (rare) is re-encoded once.
        try {
          const transcoded = await transcodeToJpeg(bytes, DOWNSCALE_EDGE)
          image = await pdf.embedJpg(transcoded.data)
        } catch (fallbackError) {
          if (fallbackError instanceof ConversionError && fallbackError.reason === 'memory') {
            throw fallbackError
          }
          if (isOutOfMemory(fallbackError)) {
            throw new ConversionError(
              'memory',
              `The browser ran out of memory on page ${index + 1}. Try a smaller archive or close other tabs.`,
            )
          }
          skipPage(index + 1)
          continue
        }
      }

      if (options.pageSize === 'a4') {
        const scale = Math.min(A4_WIDTH / image.width, A4_HEIGHT / image.height)
        const width = image.width * scale
        const height = image.height * scale
        const page = pdf.addPage([A4_WIDTH, A4_HEIGHT])
        page.drawImage(image, {
          x: (A4_WIDTH - width) / 2,
          y: (A4_HEIGHT - height) / 2,
          width,
          height,
        })
      } else {
        // Original size: pixels keep their authored physical size at 96 DPI
        // (1px = 0.75pt) and are not resampled.
        const width = image.width * PX_TO_PT
        const height = image.height * PX_TO_PT
        const page = pdf.addPage([width, height])
        page.drawImage(image, { x: 0, y: 0, width, height })
      }

      options.onProgress?.(index + 1, total)
      // Yield so the progress bar repaints and the cancel button stays usable.
      await new Promise((resolve) => setTimeout(resolve, 0))
    }

    if (options.signal?.aborted) {
      throw new ConversionError('cancelled', 'Conversion cancelled.')
    }

    if (skipped === total) {
      throw new ConversionError(
        'unreadable',
        'Every page in this archive failed to decode. The image data may be corrupt.',
        archiveDiagnostics,
      )
    }

    const saved = await pdf.save()
    return {
      blob: new Blob([saved], { type: 'application/pdf' }),
      pages: total - skipped,
      skipped,
    }
  } catch (error) {
    if (error instanceof ConversionError) {
      // Memory/unknown failures are thrown without facts; attach the same set
      // so every failure event explains what the archive looked like.
      error.diagnostics ??= archiveDiagnostics
      throw error
    }
    if (isOutOfMemory(error)) {
      throw new ConversionError(
        'memory',
        'The browser ran out of memory while writing the PDF. Try a smaller archive, or close other tabs and try again.',
        archiveDiagnostics,
        'write',
      )
    }
    throw new ConversionError(
      'unknown',
      error instanceof Error && error.message
        ? `Conversion failed: ${error.message}`
        : 'Conversion failed for an unknown reason.',
      archiveDiagnostics,
      'other',
    )
  } finally {
    await reader.close().catch(() => undefined)
  }
}
