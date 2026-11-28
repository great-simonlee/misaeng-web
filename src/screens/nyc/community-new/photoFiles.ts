

let photoKeySeq = 0

export function createPhotoKey(prefix: 'menu' | 'gallery') {
  photoKeySeq += 1
  return `${prefix}_${Date.now().toString(36)}_${photoKeySeq}`
}

function isLikelyImageFile(file: File) {
  if (file.type.startsWith('image/')) return true
  // HEIC 등 일부 환경에서 type이 비어 있음
  return /\.(jpe?g|png|webp|gif|heic|heif)$/i.test(file.name)
}

export function pickImageFiles(files: FileList, remaining: number) {
  return Array.from(files).filter(isLikelyImageFile).slice(0, remaining)
}
