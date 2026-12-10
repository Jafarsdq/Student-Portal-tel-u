import type { ClassStatus, NotificationType, TaskType } from '@/types/database'

export const STATUS_CONFIG: Record<
  ClassStatus,
  {
    label: string
    shortLabel: string
    badgeClass: string
    accentText: string
    cardTint: string
  }
> = {
  ongoing: {
    label: 'Sedang Berlangsung',
    shortLabel: 'Berlangsung',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    accentText: 'text-amber-600',
    cardTint: 'bg-amber-50/70',
  },
  online: {
    label: 'Kelas Online',
    shortLabel: 'Online',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    accentText: 'text-sky-600',
    cardTint: 'bg-sky-50/70',
  },
  lecturer_absent: {
    label: 'Dosen Tidak Hadir · Diganti Online',
    shortLabel: 'Diganti Online',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    accentText: 'text-rose-600',
    cardTint: 'bg-rose-50/70',
  },
  upcoming: {
    label: 'Jadwal Mendatang',
    shortLabel: 'Mendatang',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    accentText: 'text-indigo-600',
    cardTint: 'bg-indigo-50/70',
  },
  completed: {
    label: 'Selesai',
    shortLabel: 'Selesai',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    accentText: 'text-emerald-700',
    cardTint: 'bg-emerald-50/70',
  },
}

export const TASK_TYPE_LABELS: Record<TaskType, string> = {
  tugas: 'Tugas Kuliah',
  kelas: 'Jadwal Kelas',
  info: 'Informasi',
}

export const NOTIF_CONFIG: Record<
  NotificationType,
  {
    label: string
    letter: string
    iconBg: string
    pillClass: string
  }
> = {
  tugas_baru: {
    label: 'Tugas Baru',
    letter: 'T',
    iconBg: 'bg-amber-100 text-amber-700',
    pillClass: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  dosen_tidak_hadir: {
    label: 'Dosen Tidak Hadir',
    letter: '!',
    iconBg: 'bg-rose-100 text-rose-700',
    pillClass: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  kelas_online: {
    label: 'Kelas Diganti Online',
    letter: 'O',
    iconBg: 'bg-sky-100 text-sky-700',
    pillClass: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  pengumuman: {
    label: 'Pengumuman',
    letter: 'P',
    iconBg: 'bg-emerald-100 text-emerald-700',
    pillClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
}

/** Ensures only http/https meeting URLs are opened in the browser. */
export function normalizeMeetingUrl(raw?: string | null): string | null {
  if (!raw) return null
  const trimmed = raw.trim()
  if (!trimmed) return null
  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`

  try {
    const parsed = new URL(withProtocol)
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString()
    }
    return null
  } catch {
    return null
  }
}

export function formatDateID(dateStr?: string | null): string {
  if (!dateStr) return '-'
  const date = new Date(dateStr)
  if (Number.isNaN(date.getTime())) return dateStr
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

export function formatDateTimeID(dateStr?: string | null): string {
  if (!dateStr) return '-'
  const date = new Date(dateStr)
  if (Number.isNaN(date.getTime())) return dateStr
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

export function relativeTimeID(dateStr: string, nowMs: number): string {
  const date = new Date(dateStr)
  if (Number.isNaN(date.getTime())) return ''
  const diffMs = nowMs - date.getTime()
  const mins = Math.floor(diffMs / 60000)
  if (mins < 1) return 'Baru saja'
  if (mins < 60) return `${mins} mnt lalu`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours} jam lalu`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days} hari lalu`
  return formatDateID(dateStr)
}

export function toLocalDateKey(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function getInitials(name?: string | null, email?: string | null): string {
  const source = (name || email || 'U').trim()
  const parts = source.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  }
  return source.slice(0, 2).toUpperCase()
}
