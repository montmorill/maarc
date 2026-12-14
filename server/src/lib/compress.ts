import LZString from 'lz-string'

/** 与 C# SaveDataCompression 一致：LZString CompressToUint8Array / DecompressFromUint8Array */
export function compressSaveData(jsonData: string | null | undefined): Buffer {
  if (!jsonData) return Buffer.alloc(0)
  const arr = (LZString as any).compressToUint8Array(jsonData) as Uint8Array | number[]
  return Buffer.from(arr)
}

export function decompressSaveData(compressed: Uint8Array | Buffer | null | undefined): string | null {
  if (!compressed || compressed.length === 0) return null
  const fn = (LZString as any).decompressFromUint8Array
  if (typeof fn !== 'function') {
    throw new Error('lz-string 不支持 decompressFromUint8Array')
  }
  const res = fn.call(LZString, compressed)
  return res ?? null
}

export function tryDecompressSaveData(compressed: Uint8Array | Buffer | null | undefined): string | null {
  try {
    return decompressSaveData(compressed)
  } catch {
    return null
  }
}
