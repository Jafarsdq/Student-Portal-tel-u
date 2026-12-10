export type UserRole = 'admin' | 'user'

export type ClassStatus =
  | 'ongoing'
  | 'upcoming'
  | 'online'
  | 'lecturer_absent'
  | 'completed'

export type TaskType = 'tugas' | 'kelas' | 'info'

export type NotificationType =
  | 'tugas_baru'
  | 'dosen_tidak_hadir'
  | 'kelas_online'
  | 'pengumuman'

export interface Profile {
  id: string
  email: string | null
  full_name: string | null
  nim_or_nidn: string | null
  role: UserRole
  avatar_url: string | null
  created_at?: string
}

export interface TaskItem {
  id: string
  title: string
  course_name: string
  course_code: string
  lecturer_name: string
  description: string | null
  task_type: TaskType
  class_status: ClassStatus
  meeting_link: string | null
  venue: string | null
  scheduled_date: string | null // YYYY-MM-DD
  time_range: string | null // e.g. "08:00 - 10:00"
  deadline: string | null // ISO timestamp or YYYY-MM-DDTHH:mm
  created_by?: string | null
  created_at: string
  updated_at?: string | null
}

export interface NotificationItem {
  id: string
  title: string
  message: string
  type: NotificationType
  course_code: string | null
  meeting_link: string | null
  task_id: string | null
  created_by?: string | null
  created_at: string
}
