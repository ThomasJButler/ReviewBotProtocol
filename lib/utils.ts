import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// The en-GB short months, spelled out here because a runtime's own locale data is not a constant:
// Node prints "Sept" and "03 Sept 2026, 16:05", Bun prints "Sep" and "03 Sep 2026 at 16:05".
const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sept',
  'Oct',
  'Nov',
  'Dec',
]
const two = (n: number) => String(n).padStart(2, '0')

/** Timestamps are rendered in UTC, by hand, so the server and the browser always agree. */
export function formatWhen(iso: string | null): string {
  if (!iso) return 'none'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'none'
  const day = `${two(date.getUTCDate())} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`
  return `${day}, ${two(date.getUTCHours())}:${two(date.getUTCMinutes())}`
}

export function formatDuration(seconds: number | null): string {
  if (seconds === null || seconds === undefined) return 'none'
  if (seconds < 60) return `${seconds.toFixed(1)} s`
  const minutes = Math.floor(seconds / 60)
  return `${minutes} m ${Math.round(seconds - minutes * 60)} s`
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(0)} kB`
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`
  return `${(bytes / 1024 ** 3).toFixed(1)} GB`
}

export function shortSha(sha: string | null): string {
  return sha ? sha.slice(0, 7) : 'none'
}

/** github.com is the only host this dashboard ever links to. */
export function pullRequestUrl(repository: string, prNumber: number): string {
  const [owner = '', name = ''] = repository.split('/')
  return `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/pull/${Math.trunc(prNumber)}`
}

/** True for http(s) links to github.com or a subdomain of it. */
export function isGitHubUrl(raw: string | null | undefined): boolean {
  if (!raw) return false
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return false
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return false
  const host = url.hostname.toLowerCase()
  return host === 'github.com' || host.endsWith('.github.com')
}
