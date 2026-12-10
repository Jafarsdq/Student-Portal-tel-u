'use client'

import {
  Calendar,
  Clock,
  Copy,
  Check,
  ExternalLink,
  MapPin,
  Pencil,
  Trash2,
  User,
  X,
} from 'lucide-react'
import { useState } from 'react'
import {
  STATUS_CONFIG,
  TASK_TYPE_LABELS,
  formatDateID,
  formatDateTimeID,
  normalizeMeetingUrl,
} from './portal-utils'
import type { TaskItem } from '@/types/database'

interface TaskDetailModalProps {
  task: TaskItem
  isAdmin: boolean
  onClose: () => void
  onEdit: (task: TaskItem) => void
  onDelete: (taskId: string) => void
}

export function TaskDetailModal({
  task,
  isAdmin,
  onClose,
  onEdit,
  onDelete,
}: TaskDetailModalProps) {
  const [copied, setCopied] = useState(false)
  const statusInfo = STATUS_CONFIG[task.class_status] ?? STATUS_CONFIG.upcoming
  const safeUrl = normalizeMeetingUrl(task.meeting_link)

  const handleCopy = async () => {
    if (!safeUrl) return
    await navigator.clipboard.writeText(safeUrl)
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-4">
      <div className="bg-white w-full max-w-lg rounded-2xl border border-slate-100 shadow-xl overflow-hidden">
        <div className="flex items-start justify-between px-6 py-4 border-b border-slate-100">
          <div className="space-y-1 pr-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700">
                {task.course_code}
              </span>
              <span
                className={`text-[11px] font-medium px-2.5 py-0.5 rounded-full border ${statusInfo.badgeClass}`}
              >
                {statusInfo.label}
              </span>
              <span className="text-[11px] text-slate-400">
                {TASK_TYPE_LABELS[task.task_type]}
              </span>
            </div>
            <h3 className="text-lg font-semibold text-slate-800">
              {task.title}
            </h3>
            <p className={`text-sm font-medium ${statusInfo.accentText}`}>
              {task.course_name}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4 text-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-600 bg-slate-50 rounded-xl p-4">
            <div className="flex items-center gap-2">
              <User className="w-4 h-4 text-slate-400 shrink-0" />
              <span>{task.lecturer_name}</span>
            </div>
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
              <span>
                {formatDateID(task.scheduled_date)}{' '}
                {task.time_range ? `· ${task.time_range}` : ''}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
              <span>{task.venue || 'Menyesuaikan informasi kelas'}</span>
            </div>
            {task.deadline && (
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-amber-500 shrink-0" />
                <span className="font-medium text-amber-700">
                  Deadline: {formatDateTimeID(task.deadline)}
                </span>
              </div>
            )}
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              Instruksi / Keterangan
            </h4>
            <p className="text-slate-600 leading-relaxed whitespace-pre-line">
              {task.description || 'Belum ada catatan tambahan dari admin kelas.'}
            </p>
          </div>

          {safeUrl ? (
            <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-4 space-y-2.5">
              <p className="text-xs font-medium text-sky-900">
                Link Meeting Online Tersedia
              </p>
              <p className="text-xs text-sky-700 truncate">{safeUrl}</p>
              <div className="flex flex-wrap gap-2">
                <a
                  href={safeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-600 text-white text-xs font-semibold transition"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  JOIN MEETING
                </a>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-semibold transition cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      Tersalin
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Salin Link
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-500">
              Belum ada link meeting online untuk agenda ini.
            </div>
          )}

          <div className="flex items-center justify-between pt-3 border-t border-slate-100">
            {isAdmin ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose()
                    onEdit(task)
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-medium transition cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(task.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-medium transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Hapus
                </button>
              </div>
            ) : (
              <span className="text-xs text-slate-400">
                Mode Mahasiswa (Baca &amp; Join Meeting)
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium transition cursor-pointer"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
