<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { BlobReader, BlobWriter, ZipWriter } from '@zip.js/zip.js'
import {
  ConversionError,
  convertCbzToPdf,
  expandNestedArchive,
  type ConvertDiagnostics,
  type PageSize,
} from './pdf'
import { fileExtension, track } from '../lib/track'

const props = defineProps<{ initialFiles?: File[] | null }>()

const { t } = useI18n()

type Phase = 'idle' | 'ready' | 'working' | 'done' | 'error'

interface QueueItem {
  id: number
  file: File
  /** Set when the file came out of a collection, so the copy can say so. */
  parent?: string
}

interface Book {
  file: File
  parent?: string
}

interface FailedItem {
  name: string
  reason: string
}

interface SkippedItem {
  name: string
  count: number
}

interface ConvertedItem {
  name: string
  blob: Blob
}

// A batch is capped so the tab keeps enough memory to build every PDF in it,
// and so a phone is not asked to hold twenty books at once.
const MAX_FILES = 20
const MAX_TOTAL_BYTES = 2 * 1024 * 1024 * 1024
// A fixed name: a batch arrives as one archive, never as a pile of downloads.
const ZIP_NAME = 'comics-pdf.zip'

const phase = ref<Phase>('idle')
const pageSize = ref<PageSize>('original')
const queue = ref<QueueItem[]>([])
const failures = ref<FailedItem[]>([])
const skippedItems = ref<SkippedItem[]>([])
const limitNotice = ref('')
const currentName = ref('')
const currentIndex = ref(0)
const batchTotal = ref(0)
const successCount = ref(0)
const showFailures = ref(false)
const showSkipped = ref(false)
// A collection is being unpacked before the queue can be shown.
const expanding = ref(false)
const fromCollection = ref(false)
const collectionSkipped = ref(0)
const errorMessage = ref('')
const downloadUrl = ref('')
const downloadBytes = ref(0)
const outputName = ref('')
const dragging = ref(false)
const done = ref(0)
const total = ref(0)
const pages = ref(0)

const input = ref<HTMLInputElement | null>(null)
let controller: AbortController | null = null
let objectUrl = ''
let nextId = 1
// Increments per selection so a slow unpack cannot overwrite a newer one.
let acceptToken = 0

const batch = computed(() => queue.value.length > 1)
const file = computed(() => (queue.value.length === 1 ? queue.value[0].file : null))
const skipped = computed(() => skippedItems.value.reduce((sum, item) => sum + item.count, 0))
const skippedLabel = computed(() =>
  skipped.value === 1
    ? t('convert.skippedOne')
    : t('convert.skippedMany', { count: skipped.value }),
)

const percent = computed(() => {
  if (batchTotal.value > 1) {
    // A batch reports one bar for the whole run: finished books plus the
    // fraction of the current one.
    const inner = total.value === 0 ? 0 : done.value / total.value
    return Math.min(100, Math.round(((currentIndex.value + inner) / batchTotal.value) * 100))
  }
  return total.value === 0 ? 0 : Math.min(100, Math.round((done.value / total.value) * 100))
})
const progressText = computed(() =>
  total.value === 0
    ? t('convert.reading')
    : t('convert.progress', { done: done.value, total: total.value }),
)

const CONVERT_ERROR_KEYS: Record<string, string> = {
  encrypted: 'convert.errEncrypted',
  unreadable: 'convert.errUnreadable',
  memory: 'convert.errMemory',
}

interface ErrorCopy {
  key: string
  params?: Record<string, unknown>
}

/**
 * Every failure names what the converter actually did and what it found: which
 * container the file really is, which step ran out of memory, whether a level
 * was already unpacked. "It failed" is never the whole answer.
 */
function errorCopy(
  reason: string,
  detail: string | undefined,
  stage: string | undefined,
  diagnostics: ConvertDiagnostics | undefined,
  item: QueueItem | null,
): ErrorCopy {
  // "RAR", "CBZ", "TIF" read as names; 7z keeps its own spelling.
  const extLabel = detail ? (detail === '7z' ? '7z' : detail.toUpperCase()) : ''

  if (reason === 'not-zip') {
    if (detail === 'rar') return { key: 'convert.errNotZipRar' }
    if (detail === '7z') return { key: 'convert.errNotZip7z' }
    return { key: 'convert.errNotZip' }
  }

  if (reason === 'no-images' && diagnostics) {
    if (diagnostics.imageLike) {
      return { key: 'convert.errNoImagesFormat', params: { ext: extLabel || diagnostics.top } }
    }
    if (diagnostics.nestedArchive) {
      // It came out of a collection, so the outer level was already opened.
      if (item?.parent) {
        return {
          key: 'convert.errNoImagesNestedDeep',
          params: { name: item.file.name, parent: item.parent },
        }
      }
      if (detail === 'cbz' || detail === 'zip') {
        return { key: 'convert.errNoImagesNestedUnreadable' }
      }
      return { key: 'convert.errNoImagesNested', params: { ext: extLabel || 'RAR/7z' } }
    }
    if (diagnostics.images > 0 && diagnostics.usable === 0) {
      return { key: 'convert.errNoImagesFiltered' }
    }
    return { key: 'convert.errNoImages', params: { entries: diagnostics.entries } }
  }

  if (reason === 'unreadable') {
    return { key: 'convert.errUnreadable', params: { pages: diagnostics?.usable ?? 0 } }
  }

  if (reason === 'memory') {
    if (stage === 'entry-size') {
      return { key: 'convert.errMemorySize', params: { size: detail ?? '96' } }
    }
    if (stage === 'entry-read') return { key: 'convert.errMemoryRead' }
    if (stage === 'decode') return { key: 'convert.errMemoryDecode' }
    if (stage === 'encode') return { key: 'convert.errMemoryEncode' }
    if (stage === 'document') return { key: 'convert.errMemoryDocument' }
    if (stage === 'write') return { key: 'convert.errMemoryWrite' }
    return { key: 'convert.errMemory' }
  }

  return { key: CONVERT_ERROR_KEYS[reason] ?? 'convert.errUnknown' }
}

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`
  const mb = bytes / (1024 * 1024)
  return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`
}

function pdfFileName(name: string): string {
  return `${name.replace(/\.[^.]+$/, '') || 'comic'}.pdf`
}

const pdfName = computed(() => pdfFileName(file.value?.name ?? 'comic'))
const sizeLabel = computed(() => formatBytes(downloadBytes.value))
const queueSize = computed(() =>
  formatBytes(queue.value.reduce((sum, item) => sum + item.file.size, 0)),
)
const currentFileLabel = computed(() => currentName.value || file.value?.name || '')
const booksLabel = computed(() =>
  successCount.value === 1
    ? t('convert.booksOne', { count: 1 })
    : t('convert.booksMany', { count: successCount.value }),
)
const zipOutput = computed(() => outputName.value === ZIP_NAME)

function releaseDownload(): void {
  if (objectUrl) {
    URL.revokeObjectURL(objectUrl)
    objectUrl = ''
  }
  downloadUrl.value = ''
}

function clearResult(): void {
  releaseDownload()
  errorMessage.value = ''
  downloadBytes.value = 0
  outputName.value = ''
  pages.value = 0
  skippedItems.value = []
  failures.value = []
  showSkipped.value = false
  showFailures.value = false
  successCount.value = 0
  done.value = 0
  total.value = 0
}

function pick(): void {
  input.value?.click()
}

function sameFile(a: File, b: File): boolean {
  return a.name === b.name && a.size === b.size && a.lastModified === b.lastModified
}

function pushBook(books: Book[], book: Book): 'ok' | 'dup' | 'stop' {
  if (books.length >= MAX_FILES) {
    limitNotice.value = t('convert.limitFiles', { max: MAX_FILES })
    return 'stop'
  }
  // The same archive dropped twice would only produce a duplicate PDF.
  if (books.some((item) => sameFile(item.file, book.file))) return 'dup'
  const bytes = books.reduce((sum, item) => sum + item.file.size, 0) + book.file.size
  if (bytes > MAX_TOTAL_BYTES) {
    limitNotice.value = t('convert.limitBytes', { size: formatBytes(MAX_TOTAL_BYTES) })
    return 'stop'
  }
  books.push(book)
  return 'ok'
}

async function accept(incoming: FileList | File[] | null | undefined): Promise<void> {
  if (phase.value === 'working') return
  const picked = incoming ? Array.from(incoming) : []
  if (picked.length === 0) return

  // A pick or drop replaces a finished result; from the ready list it appends.
  const appending = phase.value === 'ready'
  if (!appending) {
    controller?.abort()
    queue.value = []
    fromCollection.value = false
    collectionSkipped.value = 0
  }
  limitNotice.value = ''
  clearResult()

  const books: Book[] = appending
    ? queue.value.map((item) => ({ file: item.file, parent: item.parent }))
    : []
  const token = ++acceptToken
  // Unpacking a collection reads the inner archives, which is not instant; the
  // notice only appears if it actually takes a moment, so a plain CBZ does not
  // flash it.
  const timer = setTimeout(() => (expanding.value = true), 150)
  try {
    for (const next of picked) {
      const expanded = await expandNestedArchive(next)
      if (expanded) {
        fromCollection.value = true
        collectionSkipped.value += expanded.skipped
      }
      const group: Book[] = expanded
        ? expanded.books.map((file) => ({ file, parent: next.name }))
        : [{ file: next }]
      let stopped = false
      for (const book of group) {
        if (pushBook(books, book) === 'stop') {
          stopped = true
          break
        }
      }
      if (stopped) break
    }
  } finally {
    clearTimeout(timer)
    expanding.value = false
  }
  if (token !== acceptToken) return

  queue.value = books.map((book) => ({ id: nextId++, file: book.file, parent: book.parent }))
  phase.value = queue.value.length > 0 ? 'ready' : 'idle'
}

function removeItem(id: number): void {
  if (phase.value === 'working') return
  queue.value = queue.value.filter((item) => item.id !== id)
  limitNotice.value = ''
  if (queue.value.length === 0) reset()
}

function onPick(event: Event): void {
  const target = event.target as HTMLInputElement
  void accept(target.files)
  target.value = ''
}

function onDrop(event: DragEvent): void {
  dragging.value = false
  void accept(event.dataTransfer?.files)
}

function download(): void {
  if (!downloadUrl.value || !outputName.value) return
  const link = document.createElement('a')
  link.href = downloadUrl.value
  link.download = outputName.value
  document.body.appendChild(link)
  link.click()
  link.remove()
}

// Each book keeps its own PDF inside the archive; pages are never merged, so a
// file that fails to open cannot silently shift the others' page numbers.
async function packZip(items: ConvertedItem[]): Promise<Blob> {
  const writer = new ZipWriter(new BlobWriter('application/zip'))
  const used = new Map<string, number>()
  for (const item of items) {
    const base = pdfFileName(item.name)
    const seen = used.get(base) ?? 0
    used.set(base, seen + 1)
    // Two archives can share a base name; the second one keeps a suffix.
    const name = seen === 0 ? base : base.replace(/\.pdf$/i, ` (${seen + 1}).pdf`)
    // PDFs are already compressed, so storing them keeps the archive quick.
    await writer.add(name, new BlobReader(item.blob), { level: 0 })
  }
  return (await writer.close()) as Blob
}

function closeFailures(): void {
  showFailures.value = false
  showSkipped.value = skipped.value > 0
}

async function convert(): Promise<void> {
  if (phase.value === 'working' || queue.value.length === 0) return

  const items = queue.value.slice()
  const isBatch = items.length > 1
  controller = new AbortController()
  limitNotice.value = ''
  clearResult()
  currentIndex.value = 0
  currentName.value = ''
  batchTotal.value = items.length
  phase.value = 'working'
  track('conv_start', {
    files: items.length,
    page_size: pageSize.value,
    collection: fromCollection.value ? true : undefined,
  })
  const startedAt = performance.now()

  const converted: ConvertedItem[] = []
  let cancelled = false

  // One book at a time: memory stays bounded and Cancel keeps a clear meaning.
  for (let index = 0; index < items.length; index += 1) {
    const item = items[index]
    const source = item.file
    currentIndex.value = index
    currentName.value = source.name
    done.value = 0
    total.value = 0

    try {
      const result = await convertCbzToPdf(source, {
        pageSize: pageSize.value,
        signal: controller.signal,
        onProgress: (current, count) => {
          done.value = current
          total.value = count
        },
      })
      converted.push({ name: source.name, blob: result.blob })
      pages.value += result.pages
      if (result.skipped > 0) skippedItems.value.push({ name: source.name, count: result.skipped })
    } catch (error) {
      const reason = error instanceof ConversionError ? error.reason : 'unknown'
      // Cancelling is a user choice, not a failure, so it is not reported.
      if (reason === 'cancelled') {
        cancelled = true
        break
      }
      const diagnostics = error instanceof ConversionError ? error.diagnostics : undefined
      const thrown = error instanceof ConversionError ? error : null
      track('conv_fail', {
        reason,
        page_size: pageSize.value,
        files: isBatch ? items.length : undefined,
        // Elapsed time separates an instant rejection from a run that died late.
        ms: Math.round(performance.now() - startedAt),
        // "memory" and "unknown" cover several causes; the step tells them apart.
        stage: thrown?.stage,
        // The container is read from the first bytes: a CBR renamed to .cbz would
        // otherwise look like a plain .cbz in file_ext.
        container: reason === 'not-zip' ? thrown?.detail : undefined,
        // How far the book got, in 10% steps: page 3 of 100 and page 90 of 100
        // point at different causes.
        fail_at: total.value > 0 ? Math.round((done.value / total.value) * 10) * 10 : undefined,
        // A page too large to hold reports its size, so the cap can be judged.
        size_mb: thrown?.stage === 'entry-size' ? Number(thrown.detail) : undefined,
        // Coarse file facts: the extension and the size, never the file name.
        file_ext: fileExtension(source.name),
        bytes: source.size,
        entries: diagnostics?.entries,
        images: diagnostics?.images,
        usable: diagnostics?.usable,
        encrypted: diagnostics?.encrypted,
        entry_ext: diagnostics?.ext,
        image_like: diagnostics?.imageLike,
        nested_archive: diagnostics?.nestedArchive,
      })
      const copy = errorCopy(reason, thrown?.detail, thrown?.stage, diagnostics, item)
      const copyText = copy.params ? t(copy.key, copy.params) : t(copy.key)
      failures.value.push({ name: source.name, reason: copyText })
    }
  }

  controller = null

  if (cancelled) {
    clearResult()
    batchTotal.value = 0
    phase.value = queue.value.length > 0 ? 'ready' : 'idle'
    return
  }

  // Nothing to download: the panel explains what went wrong instead.
  if (converted.length === 0) {
    errorMessage.value = isBatch
      ? t('convert.allFailed', { count: items.length })
      : (failures.value[0]?.reason ?? t('convert.errUnknown'))
    batchTotal.value = items.length
    phase.value = 'error'
    return
  }

  try {
    if (converted.length === 1) {
      // A single book still arrives as its own PDF, named after the archive.
      objectUrl = URL.createObjectURL(converted[0].blob)
      downloadBytes.value = converted[0].blob.size
      outputName.value = pdfFileName(converted[0].name)
    } else {
      const zip = await packZip(converted)
      objectUrl = URL.createObjectURL(zip)
      downloadBytes.value = zip.size
      outputName.value = ZIP_NAME
    }
    downloadUrl.value = objectUrl
  } catch {
    // Every book converted but packaging failed: worth its own reason.
    track('conv_fail', {
      reason: 'zip-write',
      files: items.length,
      page_size: pageSize.value,
    })
    errorMessage.value = t('convert.errUnknown')
    failures.value = []
    phase.value = 'error'
    return
  }

  successCount.value = converted.length
  phase.value = 'done'
  showFailures.value = failures.value.length > 0
  showSkipped.value = failures.value.length === 0 && skipped.value > 0
  track('conv_success', {
    files: items.length,
    ok: converted.length,
    failed: failures.value.length,
    pages: pages.value,
    skipped: skipped.value,
    ms: Math.round(performance.now() - startedAt),
    page_size: pageSize.value,
    output: converted.length === 1 ? 'pdf' : 'zip',
  })
  download()
}

function cancel(): void {
  controller?.abort()
}

function reset(): void {
  controller?.abort()
  controller = null
  acceptToken += 1
  clearResult()
  queue.value = []
  limitNotice.value = ''
  currentName.value = ''
  currentIndex.value = 0
  batchTotal.value = 0
  expanding.value = false
  fromCollection.value = false
  collectionSkipped.value = 0
  phase.value = 'idle'
}

onMounted(() => {
  if (props.initialFiles && props.initialFiles.length > 0) void accept(props.initialFiles)
})

onBeforeUnmount(() => {
  controller?.abort()
  releaseDownload()
})
</script>

<template>
  <div
    class="conv"
    :class="{ 'conv--drag': dragging }"
    @dragover.prevent="dragging = true"
    @dragleave="dragging = false"
    @drop.prevent="onDrop"
  >
    <div v-if="phase === 'idle' && !expanding" class="conv__panel">
      <p class="conv__kicker">{{ t('convert.kicker') }}</p>
      <h2 class="conv__title">{{ t('convert.title') }}</h2>
      <p class="conv__lead">{{ t('convert.lead') }}</p>
      <button class="conv__primary" type="button" data-convert-open @click="pick">
        {{ t('convert.choose') }}
      </button>
      <input
        ref="input"
        class="conv__input"
        type="file"
        multiple
        accept=".cbz,.zip"
        :aria-label="t('convert.chooseAria')"
        @change="onPick"
      />
      <p class="conv__fine">{{ t('convert.fine') }}</p>
    </div>

    <div v-else-if="expanding" class="conv__panel">
      <p class="conv__kicker">{{ t('convert.reading') }}</p>
      <h2 class="conv__title">{{ t('convert.unpacking') }}</h2>
    </div>

    <div v-else-if="phase === 'ready'" class="conv__panel">
      <p class="conv__kicker">{{ t('convert.ready') }}</p>
      <template v-if="batch">
        <h2 class="conv__title">
          {{ t('convert.selectedMany', { count: queue.length, size: queueSize }) }}
        </h2>
        <ul class="conv__list">
          <li v-for="item in queue" :key="item.id">
            <span class="conv__name">{{ item.file.name }}</span>
            <button
              class="conv__remove"
              type="button"
              :aria-label="t('convert.removeFile', { name: item.file.name })"
              @click="removeItem(item.id)"
            >
              ×
            </button>
          </li>
        </ul>
      </template>
      <template v-else>
        <h2 class="conv__title">{{ pdfName }}</h2>
        <p class="conv__lead conv__file">{{ file?.name }}</p>
      </template>

      <p v-if="fromCollection" class="conv__fine">{{ t('convert.expandedNote') }}</p>
      <p v-if="collectionSkipped > 0" class="conv__error" role="status">
        {{ t('convert.expandedSkipped', { count: collectionSkipped }) }}
      </p>

      <p v-if="limitNotice" class="conv__error" role="status">{{ limitNotice }}</p>

      <fieldset class="conv__options">
        <legend class="conv__legend">{{ t('convert.pageSize') }}</legend>
        <label class="conv__option">
          <input v-model="pageSize" type="radio" value="original" name="page-size" />
          <span>
            <strong>{{ t('convert.sizeOriginal') }}</strong>
            <small>{{ t('convert.sizeOriginalNote') }}</small>
          </span>
        </label>
        <label class="conv__option">
          <input v-model="pageSize" type="radio" value="a4" name="page-size" />
          <span>
            <strong>{{ t('convert.sizeA4') }}</strong>
            <small>{{ t('convert.sizeA4Note') }}</small>
          </span>
        </label>
      </fieldset>

      <div class="conv__actions">
        <template v-if="batch">
          <button class="conv__primary" type="button" data-convert-start @click="convert">
            {{ t('convert.startMany', { count: queue.length }) }}
          </button>
          <button class="conv__secondary" type="button" @click="pick">
            {{ t('convert.addMore') }}
          </button>
          <button class="conv__secondary" type="button" @click="reset">
            {{ t('convert.clear') }}
          </button>
        </template>
        <template v-else>
          <button class="conv__primary" type="button" data-convert-start @click="convert">
            {{ t('convert.start') }}
          </button>
          <button class="conv__secondary" type="button" data-convert-reset @click="reset">
            {{ t('convert.startAnother') }}
          </button>
        </template>
      </div>
      <p class="conv__fine">{{ t('convert.fineDownload') }}</p>
    </div>

    <div v-else-if="phase === 'working'" class="conv__panel">
      <p class="conv__kicker">{{ t('convert.working') }}</p>
      <h2 class="conv__title">{{ t('convert.building') }}</h2>
      <p class="conv__lead conv__file">{{ currentFileLabel }}</p>
      <p v-if="batch" class="conv__fine">
        {{ t('convert.bookProgress', { done: currentIndex + 1, total: batchTotal }) }}
      </p>
      <div
        class="conv__bar"
        role="progressbar"
        aria-valuemin="0"
        aria-valuemax="100"
        :aria-valuenow="percent"
        :aria-valuetext="progressText"
      >
        <span :style="{ width: `${percent}%` }"></span>
      </div>
      <p class="conv__fine">{{ progressText }} · {{ percent }}%</p>
      <button class="conv__secondary" type="button" data-convert-cancel @click="cancel">
        {{ t('convert.cancel') }}
      </button>
    </div>

    <div v-else-if="phase === 'done'" class="conv__panel">
      <p class="conv__kicker">{{ t('convert.done') }}</p>
      <h2 class="conv__title">
        {{ zipOutput ? t('convert.batchTitle') : t('convert.readyTitle') }}
      </h2>
      <p class="conv__lead">
        <template v-if="batch">{{ booksLabel }} · </template>
        <template v-if="pages === 1">{{ t('convert.pagesOne', { count: pages }) }}</template>
        <template v-else>{{ t('convert.pagesMany', { count: pages }) }}</template>
        · {{ sizeLabel }}
        <span v-if="pageSize === 'a4'"> · {{ t('convert.a4Note') }}</span>
        <span v-else> · {{ t('convert.originalNote') }}</span>
      </p>
      <div class="conv__actions">
        <a class="conv__primary" :href="downloadUrl" :download="outputName" data-convert-download>
          {{ t('convert.download', { name: outputName }) }}
        </a>
        <button class="conv__secondary" type="button" data-convert-reset @click="reset">
          {{ t('convert.convertAnother') }}
        </button>
      </div>
      <p v-if="failures.length > 0" class="conv__fine">
        <button class="conv__link" type="button" data-convert-failures @click="showFailures = true">
          {{ t('convert.showFailed') }}
        </button>
      </p>
      <p class="conv__fine">{{ t('convert.fineDone') }}</p>
    </div>

    <div v-else class="conv__panel">
      <p class="conv__kicker">{{ t('convert.failed') }}</p>
      <h2 class="conv__title">{{ t('convert.failedTitle') }}</h2>
      <p class="conv__error" role="alert">{{ errorMessage }}</p>
      <ul v-if="failures.length > 1" class="conv__list conv__list--failures">
        <li v-for="(item, index) in failures" :key="index">
          <span class="conv__name">{{ item.name }}</span>
          <span class="conv__reason">{{ item.reason }}</span>
        </li>
      </ul>
      <button class="conv__secondary" type="button" data-convert-reset @click="reset">
        {{ t('convert.tryAnother') }}
      </button>
    </div>

    <div v-if="showSkipped" class="conv__overlay" @click.self="showSkipped = false">
      <div
        class="conv__dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="conv-skipped-title"
      >
        <h2 id="conv-skipped-title" class="conv__title">{{ t('convert.skippedTitle') }}</h2>
        <p class="conv__lead">{{ skippedLabel }}</p>
        <ul v-if="batch && skippedItems.length > 0" class="conv__list">
          <li v-for="(item, index) in skippedItems" :key="index">
            <span class="conv__name">{{ item.name }}</span>
            <span class="conv__reason">{{ t('convert.pagesMany', { count: item.count }) }}</span>
          </li>
        </ul>
        <button
          class="conv__primary"
          type="button"
          data-convert-dismiss
          @click="showSkipped = false"
        >
          {{ t('convert.close') }}
        </button>
      </div>
    </div>

    <div v-if="showFailures" class="conv__overlay" @click.self="closeFailures">
      <div
        class="conv__dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="conv-failures-title"
      >
        <h2 id="conv-failures-title" class="conv__title">{{ t('convert.partialTitle') }}</h2>
        <p class="conv__lead">
          {{ t('convert.partialLead', { failed: failures.length, total: batchTotal }) }}
        </p>
        <ul class="conv__list conv__list--failures">
          <li v-for="(item, index) in failures" :key="index">
            <span class="conv__name">{{ item.name }}</span>
            <span class="conv__reason">{{ item.reason }}</span>
          </li>
        </ul>
        <button
          class="conv__primary"
          type="button"
          data-convert-dismiss
          @click="closeFailures"
        >
          {{ t('convert.close') }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.conv {
  min-height: 260px;
  border-radius: 0;
  background: var(--surface);
  color: var(--ink);
  padding: 30px 26px;
  transition: outline-color 0.15s ease;
  outline: 2px dashed transparent;
  outline-offset: -10px;
}

.conv--drag {
  outline-color: var(--accent-line);
}

.conv__panel {
  max-width: 34rem;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
  text-align: center;
  align-items: center;
}

.conv__kicker {
  margin: 0;
  font-family: var(--font-mono);
  font-size: 12px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--accent);
}

.conv__title {
  margin: 0;
  font-size: clamp(1.25rem, 3vw, 1.6rem);
  line-height: 1.25;
  word-break: break-word;
}

.conv__lead {
  margin: 0;
  color: var(--muted);
  font-size: 15px;
  line-height: 1.6;
}

.conv__file {
  font-family: var(--font-mono);
  font-size: 13px;
  color: var(--ink-soft);
  word-break: break-all;
}

.conv__input {
  display: none;
}

.conv__list {
  width: 100%;
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-height: 220px;
  overflow-y: auto;
  text-align: left;
}

.conv__list li {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 10px;
  border: 1px solid var(--rule);
  background: var(--card-bg);
  font-size: 13px;
}

.conv__name {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
  font-family: var(--font-mono);
  color: var(--ink-soft);
}

.conv__reason {
  flex: none;
  max-width: 55%;
  font-size: 12px;
  color: var(--muted);
  text-align: right;
}

.conv__list--failures li {
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
}

.conv__list--failures .conv__reason {
  max-width: none;
  text-align: left;
  line-height: 1.45;
}

.conv__remove {
  flex: none;
  width: 26px;
  height: 26px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 1px solid var(--rule);
  border-radius: 0;
  background: var(--surface);
  color: var(--ink);
  font-size: 16px;
  line-height: 1;
  cursor: pointer;
}

.conv__remove:hover {
  background: var(--hover-fill);
}

.conv__link {
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  color: var(--accent);
  text-decoration: underline;
  cursor: pointer;
}

.conv__options {
  margin: 6px 0 0;
  padding: 0;
  border: 0;
  display: grid;
  gap: 8px;
  width: 100%;
  text-align: left;
}

.conv__legend {
  padding: 0;
  margin-bottom: 6px;
  font-size: 13px;
  font-weight: 600;
  color: var(--ink-soft);
}

.conv__option {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  padding: 10px 12px;
  border: 1.5px solid var(--rule);
  border-radius: 0;
  cursor: pointer;
  background: var(--card-bg);
}

.conv__option:hover {
  background: var(--card-bg-hover);
}

.conv__option:has(input:checked) {
  border-color: var(--rule);
  background: var(--accent-soft);
}

.conv__option input {
  margin-top: 3px;
  accent-color: var(--accent);
}

.conv__option span {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.conv__option strong {
  font-size: 14px;
  font-weight: 600;
  color: var(--ink);
}

.conv__option small {
  color: var(--muted);
  font-size: 13px;
  line-height: 1.45;
}

.conv__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  justify-content: center;
  margin-top: 4px;
}

.conv__primary,
.conv__secondary {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 0 20px;
  border-radius: 0;
  font: inherit;
  font-size: 15px;
  font-weight: 600;
  text-decoration: none;
  cursor: pointer;
  border: 2px solid transparent;
  transition: background 0.15s ease, transform 0.12s ease, box-shadow 0.12s ease;
}

.conv__primary {
  background: var(--solid-bg);
  border-color: var(--solid-bg);
  color: var(--solid-ink);
  box-shadow: 4px 4px 0 var(--press-shadow);
}

.conv__primary:hover {
  background: var(--solid-hover);
  border-color: var(--solid-hover);
  transform: translate(2px, 2px);
  box-shadow: 2px 2px 0 var(--press-shadow);
}

.conv__primary:active {
  transform: translate(4px, 4px);
  box-shadow: none;
}

.conv__secondary {
  background: var(--surface);
  border-color: var(--rule);
  color: var(--ink);
}

.conv__secondary:hover {
  background: var(--hover-fill);
}

.conv__secondary:active {
  transform: translate(1px, 1px);
}

.conv__primary:focus-visible,
.conv__secondary:focus-visible,
.conv__remove:focus-visible,
.conv__link:focus-visible,
.conv__option input:focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: 2px;
}

.conv__bar {
  width: 100%;
  height: 10px;
  border: 1px solid var(--rule);
  border-radius: 0;
  background: var(--line);
  overflow: hidden;
}

.conv__bar span {
  display: block;
  height: 100%;
  background: var(--solid-bg);
  transition: width 0.12s linear;
}

.conv__fine {
  margin: 0;
  font-size: 13px;
  color: var(--faint);
}

.conv__error {
  margin: 0;
  padding: 12px 14px;
  border: 2px solid var(--notice-line);
  background: var(--notice-bg);
  color: var(--notice-ink);
  border-radius: 0;
  font-size: 14px;
  line-height: 1.55;
  text-align: left;
}

.conv__overlay {
  position: fixed;
  inset: 0;
  z-index: 50;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgba(16, 20, 24, 0.55);
}

.conv__dialog {
  width: min(28rem, 100%);
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 26px 24px;
  background: var(--surface);
  color: var(--ink);
  border: 1px solid var(--line-strong);
  border-radius: 0;
  box-shadow: 0 18px 48px rgba(0, 0, 0, 0.35);
  text-align: center;
}

@media (max-width: 760px) {
  .conv {
    min-height: 260px;
    padding: 24px 14px;
  }
}
</style>
