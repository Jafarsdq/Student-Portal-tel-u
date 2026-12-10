'use client'

import { BellRing, Loader2, X } from 'lucide-react'
import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { NotificationType } from '@/types/database'

interface NotificationModalProps {
  userId: string
  onClose: () => void
  onSaved: () => Promise<void> | void
}

export function NotificationModal({
  userId,
  onClose,
  onSaved,
}: NotificationModalProps) {
  const [type, setType] = useState<NotificationType>('dosen_tidak_hadir')
  const [title, setTitle] = useState('')
  const [courseCode, setCourseCode] = useState('')
  const [meetingLink, setMeetingLink] = useState('')
  const [message, setMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const applyQuickTemplate = (selected: NotificationType) => {
    setType(selected)
    if (selected === 'dosen_tidak_hadir' && !title) {
      setTitle('Dosen Tidak Hadir — Kelas Diganti Online')
    } else if (selected === 'tugas_baru' && !title) {
      setTitle('Pemberitahuan Tugas Baru')
    } else if (selected === 'kelas_online' && !title) {
      setTitle('Perkuliahan Dialihkan ke Online')
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setSubmitting(true)

    try {
      const supabase = createClient()
      const { error: insertError } = await supabase
        .from('notifications')
        .insert({
          type,
          title: title.trim(),
          course_code: courseCode.trim().toUpperCase() || null,
          meeting_link: meetingLink.trim() || null,
          message: message.trim(),
          created_by: userId,
        })

      if (insertError) throw insertError
      await onSaved()
      onClose()
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal mengirim pemberitahuan.'
      setError(msg)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-4">
      <div className="bg-white w-full max-w-lg rounded-2xl border border-slate-100 shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <BellRing className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-base font-semibold text-slate-800">
                Kirim Pemberitahuan Kelas
              </h3>
              <p className="text-xs text-slate-500">
                Informasikan tugas baru, dosen berhalangan, atau kelas online.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-sm">
          {error && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-rose-700 text-xs">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              Jenis Pemberitahuan
            </label>
            <select
              value={type}
              onChange={(e) =>
                applyQuickTemplate(e.target.value as NotificationType)
              }
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
            >
              <option value="dosen_tidak_hadir">
                Dosen Tidak Hadir · Kelas Diganti Online
              </option>
              <option value="tugas_baru">Tugas Baru</option>
              <option value="kelas_online">Kelas Online</option>
              <option value="pengumuman">Pengumuman Umum</option>
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                Judul Pemberitahuan *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: Dosen Tidak Hadir — Diganti Zoom"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                Kode MK
              </label>
              <input
                type="text"
                value={courseCode}
                onChange={(e) => setCourseCode(e.target.value)}
                placeholder="IF-301"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-slate-800 uppercase focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              Link Meeting Pengganti (Opsional)
            </label>
            <input
              type="url"
              value={meetingLink}
              onChange={(e) => setMeetingLink(e.target.value)}
              placeholder="https://zoom.us/j/... atau https://meet.google.com/..."
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              Isi Pemberitahuan *
            </label>
            <textarea
              rows={3}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Tuliskan detail informasi untuk mahasiswa..."
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 font-medium hover:bg-slate-50 transition cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-medium transition cursor-pointer"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              Kirim Pemberitahuan
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
