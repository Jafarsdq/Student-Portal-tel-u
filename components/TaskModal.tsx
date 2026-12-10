'use client'

import { X, Video, AlertTriangle, Loader2 } from 'lucide-react'
import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import type {
  ClassStatus,
  NotificationType,
  TaskItem,
  TaskType,
} from '@/types/database'

interface TaskModalProps {
  initialTask: TaskItem | null
  userId: string
  onClose: () => void
  onSaved: () => Promise<void> | void
}

function toDatetimeLocalValue(iso?: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function TaskModal({
  initialTask,
  userId,
  onClose,
  onSaved,
}: TaskModalProps) {
  const isEditing = Boolean(initialTask)

  const [title, setTitle] = useState(initialTask?.title ?? '')
  const [courseName, setCourseName] = useState(initialTask?.course_name ?? '')
  const [courseCode, setCourseCode] = useState(initialTask?.course_code ?? '')
  const [lecturerName, setLecturerName] = useState(
    initialTask?.lecturer_name ?? ''
  )
  const [taskType, setTaskType] = useState<TaskType>(
    initialTask?.task_type ?? 'tugas'
  )
  const [classStatus, setClassStatus] = useState<ClassStatus>(
    initialTask?.class_status ?? 'upcoming'
  )
  const [meetingLink, setMeetingLink] = useState(
    initialTask?.meeting_link ?? ''
  )
  const [venue, setVenue] = useState(initialTask?.venue ?? '')
  const [scheduledDate, setScheduledDate] = useState(
    initialTask?.scheduled_date?.slice(0, 10) ??
      new Date().toISOString().slice(0, 10)
  )
  const [timeRange, setTimeRange] = useState(
    initialTask?.time_range ?? '08:00 - 10:00 WIB'
  )
  const [deadline, setDeadline] = useState(
    toDatetimeLocalValue(initialTask?.deadline)
  )
  const [description, setDescription] = useState(
    initialTask?.description ?? ''
  )
  const [sendNotification, setSendNotification] = useState(!isEditing)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const handleStatusChange = (nextStatus: ClassStatus) => {
    setClassStatus(nextStatus)
    if (nextStatus === 'lecturer_absent') {
      if (!venue || venue.toLowerCase().includes('ruang')) {
        setVenue('Diganti Online (Zoom / Google Meet)')
      }
      setSendNotification(true)
    } else if (nextStatus === 'online') {
      if (!venue) {
        setVenue('Kelas Online')
      }
      setSendNotification(true)
    }
  }

  const deriveNotificationPayload = (
    savedTaskId: string | null
  ): {
    title: string
    message: string
    type: NotificationType
    course_code: string | null
    meeting_link: string | null
    task_id: string | null
    created_by: string
  } => {
    const cleanCourse = `${courseName.trim()}${courseCode.trim() ? ` (${courseCode.trim().toUpperCase()})` : ''}`
    if (classStatus === 'lecturer_absent') {
      return {
        title: `Dosen Tidak Hadir · ${cleanCourse}`,
        message: `${lecturerName.trim() || 'Dosen pengampu'} berhalangan hadir. Perkuliahan "${title.trim()}" diganti secara online${meetingLink.trim() ? ' — silakan gabung lewat link meeting yang tersedia.' : '.'}`,
        type: 'dosen_tidak_hadir',
        course_code: courseCode.trim().toUpperCase() || null,
        meeting_link: meetingLink.trim() || null,
        task_id: savedTaskId,
        created_by: userId,
      }
    }
    if (classStatus === 'online' && taskType === 'kelas') {
      return {
        title: `Kelas Online · ${cleanCourse}`,
        message: `Jadwal "${title.trim()}" bersama ${lecturerName.trim() || 'Dosen'} berlangsung secara online (${timeRange.trim() || 'sesuai jadwal'}).`,
        type: 'kelas_online',
        course_code: courseCode.trim().toUpperCase() || null,
        meeting_link: meetingLink.trim() || null,
        task_id: savedTaskId,
        created_by: userId,
      }
    }
    if (taskType === 'tugas') {
      return {
        title: `Tugas Baru · ${cleanCourse}`,
        message: `${title.trim()}${deadline ? ` · Batas kumpul ${new Date(deadline).toLocaleString('id-ID')}` : ''}. ${description.trim() ? description.trim().slice(0, 140) : ''}`.trim(),
        type: 'tugas_baru',
        course_code: courseCode.trim().toUpperCase() || null,
        meeting_link: meetingLink.trim() || null,
        task_id: savedTaskId,
        created_by: userId,
      }
    }
    return {
      title: `Info Kelas · ${cleanCourse}`,
      message: `${title.trim()} — ${description.trim() || venue.trim() || 'Periksa detail jadwal di portal.'}`,
      type: 'pengumuman',
      course_code: courseCode.trim().toUpperCase() || null,
      meeting_link: meetingLink.trim() || null,
      task_id: savedTaskId,
      created_by: userId,
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setSubmitting(true)

    try {
      const supabase = createClient()
      const payload = {
        title: title.trim(),
        course_name: courseName.trim(),
        course_code: courseCode.trim().toUpperCase() || 'KLS',
        lecturer_name: lecturerName.trim() || 'Dosen Pengampu',
        description: description.trim() || null,
        task_type: taskType,
        class_status: classStatus,
        meeting_link: meetingLink.trim() || null,
        venue: venue.trim() || null,
        scheduled_date: scheduledDate || null,
        time_range: timeRange.trim() || null,
        deadline: deadline ? new Date(deadline).toISOString() : null,
        updated_at: new Date().toISOString(),
      }

      let savedId: string | null = initialTask?.id ?? null

      if (isEditing && initialTask) {
        const { error: updateError } = await supabase
          .from('tasks')
          .update(payload)
          .eq('id', initialTask.id)
        if (updateError) throw updateError
      } else {
        const { data: inserted, error: insertError } = await supabase
          .from('tasks')
          .insert({ ...payload, created_by: userId })
          .select('id')
          .single()
        if (insertError) throw insertError
        savedId = inserted?.id ?? null
      }

      if (sendNotification) {
        const notifPayload = deriveNotificationPayload(savedId)
        const { error: notifError } = await supabase
          .from('notifications')
          .insert(notifPayload)
        if (notifError) throw notifError
      }

      await onSaved()
      onClose()
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal menyimpan data tugas.'
      setError(msg)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-4">
      <div className="bg-white w-full max-w-2xl rounded-2xl border border-slate-100 shadow-xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <div>
            <h3 className="text-lg font-semibold text-slate-800">
              {isEditing
                ? 'Edit Tugas / Informasi Kelas'
                : 'Tambah Tugas, Kelas & Link Meeting'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Mahasiswa akan langsung melihat informasi ini dan dapat bergabung
              lewat link meeting.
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

        <form
          onSubmit={handleSubmit}
          className="p-6 overflow-y-auto space-y-4 text-sm"
        >
          {error && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-rose-700 text-xs">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                Judul Tugas / Agenda Kelas *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: Tugas 4 REST API / Kuliah Pengganti Online"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                Kategori
              </label>
              <select
                value={taskType}
                onChange={(e) => setTaskType(e.target.value as TaskType)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
              >
                <option value="tugas">Tugas Kuliah</option>
                <option value="kelas">Jadwal Kelas</option>
                <option value="info">Informasi Penting</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                Nama Mata Kuliah *
              </label>
              <input
                type="text"
                required
                value={courseName}
                onChange={(e) => setCourseName(e.target.value)}
                placeholder="Contoh: Pemrograman Web Lanjut"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                Kode MK *
              </label>
              <input
                type="text"
                required
                value={courseCode}
                onChange={(e) => setCourseCode(e.target.value)}
                placeholder="IF-302"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-slate-800 uppercase focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                Nama Dosen Pengampu *
              </label>
              <input
                type="text"
                required
                value={lecturerName}
                onChange={(e) => setLecturerName(e.target.value)}
                placeholder="Contoh: Dr. Andi Wijaya, M.Kom."
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                Status Kehadiran / Kelas
              </label>
              <select
                value={classStatus}
                onChange={(e) =>
                  handleStatusChange(e.target.value as ClassStatus)
                }
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
              >
                <option value="ongoing">Sedang Berlangsung</option>
                <option value="upcoming">Jadwal Mendatang / Luring</option>
                <option value="online">Kelas Online</option>
                <option value="lecturer_absent">
                  Dosen Tidak Hadir → Diganti Online
                </option>
                <option value="completed">Selesai</option>
              </select>
            </div>
          </div>

          {classStatus === 'lecturer_absent' && (
            <div className="flex items-start gap-2.5 rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Mode <strong>Dosen Tidak Hadir · Diganti Online</strong> aktif.
                Pastikan Anda mengisi Link Meeting di bawah agar mahasiswa bisa
                langsung klik tombol <strong>JOIN</strong>.
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600 mb-1.5">
                <Video className="w-3.5 h-3.5 text-sky-600" />
                Link Meeting (Zoom / Google Meet / Teams)
              </label>
              <input
                type="url"
                value={meetingLink}
                onChange={(e) => setMeetingLink(e.target.value)}
                placeholder="https://meet.google.com/xxx-xxxx-xxx"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                Ruangan / Platform
              </label>
              <input
                type="text"
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
                placeholder="Contoh: Ruang 304 / Diganti Online via Zoom"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                Tanggal Kelas / Info
              </label>
              <input
                type="date"
                value={scheduledDate}
                onChange={(e) => setScheduledDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                Jam Perkuliahan
              </label>
              <input
                type="text"
                value={timeRange}
                onChange={(e) => setTimeRange(e.target.value)}
                placeholder="08:00 - 10:00 WIB"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                Deadline Tugas (Opsional)
              </label>
              <input
                type="datetime-local"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              Detail Instruksi Tugas / Catatan Kelas
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Tuliskan instruksi pengerjaan tugas, format pengumpulan, atau alasan kelas diganti online..."
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
            />
          </div>

          <label className="flex items-center gap-2.5 rounded-xl bg-emerald-50/70 border border-emerald-100 px-3.5 py-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={sendNotification}
              onChange={(e) => setSendNotification(e.target.checked)}
              className="h-4 w-4 rounded border-emerald-300 text-emerald-600 focus:ring-emerald-500"
            />
            <span className="text-xs font-medium text-emerald-900">
              Kirim pemberitahuan otomatis ke semua mahasiswa setelah disimpan
            </span>
          </label>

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
              {isEditing ? 'Simpan Perubahan' : 'Publikasikan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
