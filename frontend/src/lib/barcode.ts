import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader'
import type { ReaderOptions } from 'zxing-wasm/reader'
// Die WebAssembly-Datei liegt im eigenen Build – kein Nachladen von einem fremden CDN.
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url'

prepareZXingModule({
  overrides: {
    locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path),
  },
})

/** Nur noch für die alten QR-Codes des ersten Kalenders – neue Boxen tragen Farbmuster. */
const OPTIONS: ReaderOptions = {
  formats: ['QRCode'],
  tryHarder: true,
  tryInvert: false,
  maxNumberOfSymbols: 1,
}

/** Text des ersten erkannten Codes – oder null. */
export async function decode(input: ImageData | Blob): Promise<string | null> {
  const results = await readBarcodes(input, OPTIONS)
  return results.find((result) => result.isValid)?.text ?? null
}
