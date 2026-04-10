import path from 'path'

export const UPLOAD_ROOT = path.join(process.cwd(), 'uploads')

export function resolveConsultationDocumentFilePath(
  storageKey: string,
): { ok: true; fullPath: string } | { ok: false } {
  const resolvedRoot = path.resolve(UPLOAD_ROOT)
  const full = path.resolve(UPLOAD_ROOT, storageKey)
  if (!full.startsWith(resolvedRoot + path.sep) && full !== resolvedRoot) {
    return { ok: false }
  }
  return { ok: true, fullPath: full }
}
