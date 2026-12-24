export function formatLocalTime(value?: string | number | null): string {
  if (value === undefined || value === null || value === '') return '—'
  const parsed =
    typeof value === 'number'
      ? new Date(value)
      : (() => {
          const raw = value.trim()
          if (!raw) return new Date(Number.NaN)
          const hasOffset = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw)
          const iso = raw.includes('T') ? raw : raw.replace(' ', 'T')
          return new Date(hasOffset ? iso : `${iso}Z`)
        })()
  if (Number.isNaN(parsed.getTime())) return String(value)
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(parsed)
  const map: Record<string, string> = {}
  for (const p of parts) map[p.type] = p.value
  if (map.year && map.month && map.day && map.hour && map.minute && map.second) {
    return `${map.year}-${map.month}-${map.day} ${map.hour}:${map.minute}:${map.second}`
  }
  return parsed.toLocaleString()
}

export function formatBytes(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '0 B'
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB']
  let size = bytes
  let idx = 0
  while (size >= 1024 && idx < units.length - 1) {
    size /= 1024
    idx += 1
  }
  return `${size >= 10 || idx === 0 ? size.toFixed(0) : size.toFixed(1)} ${units[idx]}`
}

export function formatCpuMillis(millis?: number | null): string {
  if (!millis || millis <= 0) return '0m'
  if (millis >= 1000) {
    const cores = millis / 1000
    return `${Number.isInteger(cores) ? cores : cores.toFixed(2)} Core`
  }
  return `${millis}m`
}

export function shortImageName(image?: string | null): string {
  if (!image) return '—'
  const withoutDigest = image.split('@')[0] ?? image
  const slashIdx = withoutDigest.lastIndexOf('/')
  return slashIdx >= 0 ? withoutDigest.slice(slashIdx + 1) : withoutDigest
}

export function shortDigest(digest?: string | null): string {
  if (!digest) return ''
  const clean = digest.startsWith('sha256:') ? digest.slice(7) : digest
  return clean.length > 12 ? `sha256:${clean.slice(0, 12)}` : digest
}
