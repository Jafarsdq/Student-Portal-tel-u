'use client'

import {
  AlertTriangle,
  Bell,
  BellRing,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  ExternalLink,
  HelpCircle,
  LayoutGrid,
  LogOut,
  Menu,
  Pencil,
  Plus,
  Search,
  Share2,
  ShieldCheck,
  Trash2,
  UserCheck,
  Video,
  X,
} from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import type {
  NotificationItem,
  NotificationType,
  Profile,
  TaskItem,
} from '@/types/database'
import { CalendarWidget } from './CalendarWidget'
import { NotificationModal } from './NotificationModal'
import { TaskDetailModal } from './TaskDetailModal'
import { TaskModal } from './TaskModal'
import {
  NOTIF_CONFIG,
  STATUS_CONFIG,
  TASK_TYPE_LABELS,
  formatDateID,
  formatDateTimeID,
  getInitials,
  normalizeMeetingUrl,
  relativeTimeID,
} from './portal-utils'

type ActiveTab = 'dashboard' | 'tasks' | 'meetings' | 'notifications' | 'help'
type TaskFilter = 'all' | 'tugas' | 'online_or_absent' | 'offline'
type NotifFilter = 'all' | NotificationType

interface StudentPortalDashboardProps {
  userId: string
  userEmail: string
  serverNowMs: number
  initialProfile: Profile | null
  initialTasks: TaskItem[]
  initialNotifications: NotificationItem[]
  initialReadIds: string[]
  initialDbError: string | null
}

function sortTasks(list: TaskItem[]): TaskItem[] {
  return [...list].sort((a, b) => {
    if (a.scheduled_date && b.scheduled_date) {
      const cmp = a.scheduled_date.localeCompare(b.scheduled_date)
      if (cmp !== 0) return cmp
    } else if (a.scheduled_date) {
      return -1
    } else if (b.scheduled_date) {
      return 1
    }
    return b.created_at.localeCompare(a.created_at)
  })
}

const TASK_COLUMNS =
  'id,title,course_name,course_code,lecturer_name,description,task_type,class_status,meeting_link,venue,scheduled_date,time_range,deadline,created_by,created_at,updated_at'
const NOTIF_COLUMNS =
  'id,title,message,type,course_code,meeting_link,task_id,created_by,created_at'

export function StudentPortalDashboard({
  userId,
  userEmail,
  serverNowMs,
  initialProfile,
  initialTasks,
  initialNotifications,
  initialReadIds,
  initialDbError,
}: StudentPortalDashboardProps) {
  const router = useRouter()
  const isAdmin = initialProfile?.role === 'admin'

  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard')
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedDate, setSelectedDate] = useState<string | null>(null)
  const [taskFilter, setTaskFilter] = useState<TaskFilter>('all')
  const [notifFilter, setNotifFilter] = useState<NotifFilter>('all')

  const [tasks, setTasks] = useState<TaskItem[]>(initialTasks)
  const [notifications, setNotifications] =
    useState<NotificationItem[]>(initialNotifications)
  const [dbError, setDbError] = useState<string | null>(initialDbError)

  const [readNotifIds, setReadNotifIds] = useState<string[]>(initialReadIds)
  const [bellOpen, setBellOpen] = useState(false)
  const [toastMessage, setToastMessage] = useState<{
    title: string
    body: string
  } | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const inFlightRefreshRef = useRef<Promise<void> | null>(null)

  // Modals
  const [taskModalOpen, setTaskModalOpen] = useState(false)
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null)
  const [notifModalOpen, setNotifModalOpen] = useState(false)
  const [detailTask, setDetailTask] = useState<TaskItem | null>(null)

  const persistReadIds = useCallback(
    async (idsToInsert: string[]) => {
      if (idsToInsert.length === 0) return
      setReadNotifIds((prev) => Array.from(new Set([...prev, ...idsToInsert])))
      const supabase = createClient()
      await supabase.from('notification_reads').upsert(
        idsToInsert.map((notification_id) => ({
          user_id: userId,
          notification_id,
        })),
        { onConflict: 'user_id,notification_id', ignoreDuplicates: true }
      )
    },
    [userId]
  )

  const showToast = useCallback((title: string, body: string) => {
    setToastMessage({ title, body })
    setTimeout(() => {
      setToastMessage((prev) =>
        prev?.title === title && prev?.body === body ? null : prev
      )
    }, 5000)
  }, [])

  const refreshData = useCallback(async () => {
    if (inFlightRefreshRef.current) {
      return inFlightRefreshRef.current
    }

    const run = async () => {
      const supabase = createClient()
      const [tasksRes, notifsRes, readsRes] = await Promise.all([
        supabase
          .from('tasks')
          .select(TASK_COLUMNS)
          .order('scheduled_date', { ascending: true, nullsFirst: false })
          .order('created_at', { ascending: false })
          .limit(100),
        supabase
          .from('notifications')
          .select(NOTIF_COLUMNS)
          .order('created_at', { ascending: false })
          .limit(40),
        supabase
          .from('notification_reads')
          .select('notification_id')
          .eq('user_id', userId)
          .limit(100),
      ])

      if (tasksRes.error) {
        setDbError(tasksRes.error.message)
      } else if (notifsRes.error) {
        setDbError(notifsRes.error.message)
      } else {
        setDbError(null)
        setTasks((tasksRes.data ?? []) as TaskItem[])
        setNotifications((notifsRes.data ?? []) as NotificationItem[])
        if (!readsRes.error && readsRes.data) {
          setReadNotifIds(
            readsRes.data.map(
              (row: { notification_id: string }) => row.notification_id
            )
          )
        }
      }
    }

    const promise = run().finally(() => {
      inFlightRefreshRef.current = null
    })
    inFlightRefreshRef.current = promise
    return promise
  }, [userId])

  // Subscribe to auth changes across tabs so stale role UI never persists
  useEffect(() => {
    const supabase = createClient()
    void supabase.auth.getSession().then(({ data }) => {
      const currentId = data.session?.user?.id
      if (!currentId) {
        router.replace('/login')
      } else if (currentId !== userId) {
        window.location.reload()
      }
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        router.replace('/login')
      } else if (session?.user?.id && session.user.id !== userId) {
        window.location.reload()
      }
    })

    return () => {
      subscription.unsubscribe()
    }
  }, [router, userId])

  // Subscribe to Supabase Realtime and patch local state directly (avoids N-user query storms)
  useEffect(() => {
    const supabase = createClient()
    const channel = supabase
      .channel('portal-kelas-live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tasks' },
        (payload) => {
          if (
            payload.eventType === 'INSERT' ||
            payload.eventType === 'UPDATE'
          ) {
            const incoming = payload.new as TaskItem
            if (!incoming?.id) return
            setTasks((prev) =>
              sortTasks([
                incoming,
                ...prev.filter((item) => item.id !== incoming.id),
              ]).slice(0, 100)
            )
          } else if (payload.eventType === 'DELETE') {
            const oldId = (payload.old as { id?: string } | null)?.id
            if (oldId) {
              setTasks((prev) => prev.filter((item) => item.id !== oldId))
            }
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notifications' },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            const incoming = payload.new as NotificationItem
            if (!incoming?.id) return
            setNotifications((prev) =>
              [
                incoming,
                ...prev.filter((item) => item.id !== incoming.id),
              ].slice(0, 40)
            )
            if (incoming.title) {
              showToast(incoming.title, incoming.message)
            }
          } else if (payload.eventType === 'UPDATE') {
            const incoming = payload.new as NotificationItem
            if (!incoming?.id) return
            setNotifications((prev) =>
              prev.map((item) => (item.id === incoming.id ? incoming : item))
            )
          } else if (payload.eventType === 'DELETE') {
            const oldId = (payload.old as { id?: string } | null)?.id
            if (oldId) {
              setNotifications((prev) =>
                prev.filter((item) => item.id !== oldId)
              )
            }
          }
        }
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [showToast])

  const readSet = useMemo(() => new Set(readNotifIds), [readNotifIds])
  const unreadNotifications = useMemo(
    () => notifications.filter((n) => !readSet.has(n.id)),
    [notifications, readSet]
  )

  const markAllRead = () => {
    const unreadIds = unreadNotifications.map((n) => n.id)
    void persistReadIds(unreadIds)
  }

  const markOneRead = (id: string) => {
    if (!readSet.has(id)) {
      void persistReadIds([id])
    }
  }

  const handleLogout = async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  const handleCopyShare = async (task: TaskItem) => {
    const safeUrl = normalizeMeetingUrl(task.meeting_link)
    const text = [
      `${task.title} (${task.course_code} - ${task.course_name})`,
      `Dosen: ${task.lecturer_name}`,
      task.time_range ? `Waktu: ${task.time_range}` : '',
      safeUrl ? `Link Meeting: ${safeUrl}` : '',
    ]
      .filter(Boolean)
      .join('\n')

    await navigator.clipboard.writeText(text)
    setCopiedId(task.id)
    showToast('Tersalin ke Clipboard', 'Informasi kelas & link meeting disalin.')
    setTimeout(() => setCopiedId(null), 1800)
  }

  const handleDeleteTask = async (taskId: string) => {
    if (!isAdmin) return
    const supabase = createClient()
    const { error } = await supabase.from('tasks').delete().eq('id', taskId)
    if (error) {
      showToast('Gagal Menghapus', error.message)
      return
    }
    setDetailTask(null)
    showToast('Berhasil Dihapus', 'Informasi tugas / kelas telah dihapus.')
    await refreshData()
  }

  const handleDeleteNotification = async (notifId: string) => {
    if (!isAdmin) return
    const supabase = createClient()
    const { error } = await supabase
      .from('notifications')
      .delete()
      .eq('id', notifId)
    if (error) {
      showToast('Gagal Menghapus', error.message)
      return
    }
    await refreshData()
  }

  const handleQuickSwitchOnline = async (task: TaskItem) => {
    if (!isAdmin) return
    const supabase = createClient()
    const { error: updateErr } = await supabase
      .from('tasks')
      .update({
        class_status: 'lecturer_absent',
        venue: task.venue || 'Diganti Online (Zoom / Meet)',
        updated_at: new Date().toISOString(),
      })
      .eq('id', task.id)

    if (updateErr) {
      showToast('Gagal Memperbarui Status', updateErr.message)
      return
    }

    await supabase.from('notifications').insert({
      title: `Dosen Tidak Hadir · ${task.course_name} (${task.course_code})`,
      message: `${task.lecturer_name} berhalangan hadir. Kelas "${task.title}" dialihkan ke mode online.`,
      type: 'dosen_tidak_hadir',
      course_code: task.course_code,
      meeting_link: task.meeting_link,
      task_id: task.id,
      created_by: userId,
    })

    showToast(
      'Notifikasi Terkirim',
      `${task.course_code} ditandai dosen tidak hadir & diganti online.`
    )
    await refreshData()
  }

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return tasks.filter((t) => {
      if (selectedDate) {
        const sched = t.scheduled_date?.slice(0, 10)
        const dl = t.deadline ? t.deadline.slice(0, 10) : null
        if (sched !== selectedDate && dl !== selectedDate) return false
      }
      if (taskFilter === 'tugas' && t.task_type !== 'tugas') return false
      if (
        taskFilter === 'online_or_absent' &&
        t.class_status !== 'online' &&
        t.class_status !== 'lecturer_absent' &&
        !normalizeMeetingUrl(t.meeting_link)
      ) {
        return false
      }
      if (
        taskFilter === 'offline' &&
        (t.class_status === 'online' || t.class_status === 'lecturer_absent')
      ) {
        return false
      }
      if (!q) return true
      return (
        t.title.toLowerCase().includes(q) ||
        t.course_name.toLowerCase().includes(q) ||
        t.course_code.toLowerCase().includes(q) ||
        t.lecturer_name.toLowerCase().includes(q)
      )
    })
  }, [tasks, searchQuery, selectedDate, taskFilter])

  const filteredNotifications = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return notifications.filter((n) => {
      if (notifFilter !== 'all' && n.type !== notifFilter) return false
      if (!q) return true
      return (
        n.title.toLowerCase().includes(q) ||
        n.message.toLowerCase().includes(q) ||
        (n.course_code ?? '').toLowerCase().includes(q)
      )
    })
  }, [notifications, notifFilter, searchQuery])

  const meetingTasks = useMemo(
    () =>
      filteredTasks.filter(
        (t) =>
          Boolean(normalizeMeetingUrl(t.meeting_link)) ||
          t.class_status === 'online' ||
          t.class_status === 'lecturer_absent'
      ),
    [filteredTasks]
  )

  const lecturerAbsentTasks = useMemo(
    () => tasks.filter((t) => t.class_status === 'lecturer_absent'),
    [tasks]
  )

  const featuredPrimary = filteredTasks[0] ?? null
  const featuredSecondary = filteredTasks[1] ?? null
  const compactTasks = filteredTasks.slice(2, 6)

  const onlineCoveragePercent = useMemo(() => {
    if (tasks.length === 0) return 0
    const withOnline = tasks.filter((t) =>
      Boolean(normalizeMeetingUrl(t.meeting_link))
    ).length
    return Math.round((withOnline / tasks.length) * 100)
  }, [tasks])

  const displayName =
    initialProfile?.full_name || userEmail.split('@')[0] || 'Pengguna'

  const tabTitles: Record<ActiveTab, string> = {
    dashboard: 'Dashboard',
    tasks: 'Tugas & Jadwal Kelas',
    meetings: 'Link Meeting Online',
    notifications: 'Pusat Pemberitahuan',
    help: 'Panduan Portal Kelas',
  }

  const navItems: {
    id: ActiveTab
    label: string
    icon: typeof LayoutGrid
    badge?: number
  }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutGrid },
    { id: 'tasks', label: 'Tugas & Kelas', icon: ClipboardList },
    { id: 'meetings', label: 'Link Meeting', icon: Video },
    {
      id: 'notifications',
      label: 'Notifikasi',
      icon: Bell,
      badge: unreadNotifications.length,
    },
    { id: 'help', label: 'Panduan', icon: HelpCircle },
  ]

  const openCreateTask = () => {
    setEditingTask(null)
    setTaskModalOpen(true)
  }

  const openEditTask = (task: TaskItem) => {
    setEditingTask(task)
    setTaskModalOpen(true)
  }

  const renderFeaturedCard = (
    task: TaskItem,
    label: string,
    titleColorClass: string
  ) => {
    const safeUrl = normalizeMeetingUrl(task.meeting_link)
    const statusInfo =
      STATUS_CONFIG[task.class_status] ?? STATUS_CONFIG.upcoming
    const isCopied = copiedId === task.id

    return (
      <div className="flex flex-col justify-between rounded-2xl border border-slate-100 bg-white p-5 shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
        <div>
          <p className="text-[11px] font-semibold tracking-wider uppercase text-slate-400 mb-3">
            {label}
          </p>
          <div className="flex items-start justify-between gap-2 mb-2">
            <h3
              className={`text-base font-semibold leading-snug ${titleColorClass}`}
            >
              {task.course_name}
            </h3>
            <span className="shrink-0 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
              {task.course_code}
            </span>
          </div>
          <p className="text-xs font-medium text-slate-700 mb-2 line-clamp-1">
            {task.title}
          </p>
          <div className="space-y-1 text-xs text-slate-500">
            <p>
              {task.time_range || formatDateID(task.scheduled_date)}
              {task.deadline ? ` · DL ${formatDateID(task.deadline)}` : ''}
            </p>
            <p className="font-medium text-slate-700">{task.lecturer_name}</p>
            <p className="text-slate-500">
              Lokasi:{' '}
              <span className="text-slate-700">
                {task.venue || statusInfo.shortLabel}
              </span>
            </p>
          </div>
          <div className="mt-2.5">
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${statusInfo.badgeClass}`}
            >
              {statusInfo.label}
            </span>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          {safeUrl ? (
            <a
              href={safeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 min-w-[100px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1D8FE1] hover:bg-[#167BC4] px-3 py-2 text-xs font-semibold text-white transition"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              JOIN
            </a>
          ) : (
            <button
              type="button"
              onClick={() => setDetailTask(task)}
              className="flex-1 min-w-[100px] rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600 transition cursor-pointer"
            >
              LIHAT DETAIL
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleCopyShare(task)}
            className="flex-1 min-w-[90px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#10B981] hover:bg-[#059669] px-3 py-2 text-xs font-semibold text-white transition cursor-pointer"
          >
            {isCopied ? (
              <>
                <Check className="w-3.5 h-3.5" />
                TERSALIN
              </>
            ) : (
              <>
                <Share2 className="w-3.5 h-3.5" />
                SHARE
              </>
            )}
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => openEditTask(task)}
              title="Edit tugas / link meeting"
              className="p-2 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-700 transition cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#F4F7F6] text-slate-800 flex">
      {/* Mobile sidebar backdrop */}
      {mobileNavOpen && (
        <div
          onClick={() => setMobileNavOpen(false)}
          className="fixed inset-0 z-30 bg-slate-900/30 lg:hidden"
        />
      )}

      {/* Left Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-60 bg-white border-r border-[#E7EFEA] flex flex-col justify-between transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="p-5 space-y-5">
          {/* Brand */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500 text-white shadow-sm">
                <BookOpen className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-800 leading-tight">
                  Student Portal
                </p>
                <p className="text-[11px] text-slate-400">
                  Info Tugas &amp; Kelas
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 lg:hidden"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Search */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari tugas, matkul..."
              className="w-full rounded-xl bg-[#F4F7F6] border border-transparent focus:border-emerald-300 focus:bg-white pl-9 pr-3 py-2 text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none transition"
            />
          </div>

          {/* Nav items */}
          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon
              const active = activeTab === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id)
                    setMobileNavOpen(false)
                  }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition cursor-pointer ${
                    active
                      ? 'bg-[#E6F7F0] text-emerald-700'
                      : 'text-slate-500 hover:bg-slate-50 hover:text-slate-700'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon
                      className={`w-4 h-4 ${
                        active ? 'text-emerald-600' : 'text-slate-400'
                      }`}
                    />
                    {item.label}
                  </span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="rounded-full bg-rose-500 text-white text-[10px] font-bold px-1.5 py-0.5 min-w-[18px] text-center">
                      {item.badge}
                    </span>
                  )}
                </button>
              )
            })}
          </nav>
        </div>

        {/* Bottom Role & Logout */}
        <div className="p-5 border-t border-slate-100 space-y-3">
          <div className="rounded-xl bg-[#F4F7F6] p-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              {isAdmin ? (
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
              ) : (
                <UserCheck className="w-4 h-4 text-sky-600" />
              )}
              <span>{isAdmin ? 'Akses Admin Kelas' : 'Akses Mahasiswa'}</span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
              {isAdmin
                ? 'Dapat menambah tugas, link meeting, dan notifikasi.'
                : 'Dapat melihat tugas, notif, dan join link meeting.'}
            </p>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-slate-500 hover:bg-rose-50 hover:text-rose-600 transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Keluar
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 bg-white/90 backdrop-blur border-b border-[#E7EFEA] px-4 sm:px-7 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 lg:hidden"
            >
              <Menu className="w-4 h-4" />
            </button>
            <h1 className="text-lg sm:text-xl font-bold text-slate-800">
              {tabTitles[activeTab]}
            </h1>
            <span
              className={`hidden sm:inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold border ${
                isAdmin
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-sky-50 text-sky-700 border-sky-200'
              }`}
            >
              {isAdmin ? 'Admin' : 'Mahasiswa'}
            </span>
          </div>

          <div className="flex items-center gap-3">
            {isAdmin && (
              <div className="hidden md:flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setNotifModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100 px-3 py-2 text-xs font-semibold text-emerald-700 transition cursor-pointer"
                >
                  <BellRing className="w-3.5 h-3.5" />
                  Kirim Notif
                </button>
                <button
                  type="button"
                  onClick={openCreateTask}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah Tugas / Link
                </button>
              </div>
            )}

            {/* Notification Bell Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setBellOpen((prev) => !prev)}
                aria-label="Buka notifikasi"
                className="relative flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 transition cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadNotifications.length > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white">
                    {unreadNotifications.length > 9
                      ? '9+'
                      : unreadNotifications.length}
                  </span>
                )}
              </button>

              {bellOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl border border-slate-100 bg-white shadow-xl z-40 overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
                    <span className="text-xs font-semibold text-slate-700">
                      Pemberitahuan ({unreadNotifications.length} belum dibaca)
                    </span>
                    {unreadNotifications.length > 0 && (
                      <button
                        type="button"
                        onClick={markAllRead}
                        className="text-[11px] font-medium text-emerald-600 hover:text-emerald-700 cursor-pointer"
                      >
                        Tandai semua dibaca
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                    {notifications.length === 0 ? (
                      <p className="p-4 text-xs text-slate-400 text-center">
                        Belum ada pemberitahuan.
                      </p>
                    ) : (
                      notifications.slice(0, 6).map((notif) => {
                        const meta =
                          NOTIF_CONFIG[notif.type] ?? NOTIF_CONFIG.pengumuman
                        const isUnread = !readSet.has(notif.id)
                        const link = normalizeMeetingUrl(notif.meeting_link)
                        return (
                          <div
                            key={notif.id}
                            onClick={() => markOneRead(notif.id)}
                            className={`p-3.5 hover:bg-slate-50 transition cursor-pointer ${
                              isUnread ? 'bg-emerald-50/30' : ''
                            }`}
                          >
                            <div className="flex items-start gap-2.5">
                              <span
                                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${meta.iconBg}`}
                              >
                                {meta.letter}
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                  <p className="text-xs font-semibold text-slate-800 truncate">
                                    {notif.title}
                                  </p>
                                  {isUnread && (
                                    <span className="h-2 w-2 shrink-0 rounded-full bg-rose-500" />
                                  )}
                                </div>
                                <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                                  {notif.message}
                                </p>
                                <div className="flex items-center justify-between mt-1.5">
                                  <span className="text-[10px] text-slate-400">
                                    {relativeTimeID(notif.created_at, serverNowMs)}
                                  </span>
                                  {link && (
                                    <a
                                      href={link}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-[11px] font-semibold text-sky-600 hover:underline"
                                    >
                                      Join Meeting →
                                    </a>
                                  )}
                                </div>
                              </div>
                            </div>
                          </div>
                        )
                      })
                    )}
                  </div>
                  <div className="border-t border-slate-100 p-2.5 text-center">
                    <button
                      type="button"
                      onClick={() => {
                        setBellOpen(false)
                        setActiveTab('notifications')
                      }}
                      className="text-xs font-medium text-sky-600 hover:text-sky-700 cursor-pointer"
                    >
                      Lihat semua notifikasi
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* User Profile Chip */}
            <div className="flex items-center gap-2.5 pl-1">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 text-xs font-bold">
                {getInitials(initialProfile?.full_name, userEmail)}
              </div>
              <div className="hidden sm:block text-left">
                <p className="text-xs font-semibold text-slate-800 leading-tight">
                  {displayName}
                </p>
                <p className="text-[11px] text-slate-400 leading-tight truncate max-w-[160px]">
                  {initialProfile?.nim_or_nidn || userEmail}
                </p>
              </div>
            </div>
          </div>
        </header>

        {/* Live Toast Banner */}
        {toastMessage && (
          <div className="fixed bottom-5 right-5 z-50 max-w-sm rounded-2xl border border-emerald-200 bg-white p-4 shadow-xl flex items-start gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600">
              <BellRing className="w-4 h-4" />
            </span>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-slate-800">
                {toastMessage.title}
              </p>
              <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">
                {toastMessage.body}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setToastMessage(null)}
              className="text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Main Workspace Body */}
        <main className="flex-1 p-4 sm:p-6 lg:p-7 space-y-5 max-w-[1440px] w-full mx-auto">
          {/* DB setup warning if schema hasn't been migrated yet */}
          {dbError && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 flex items-start gap-3 text-xs text-amber-900">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">
                  Database Supabase perlu disinkronkan
                </p>
                <p className="mt-0.5 text-amber-800">
                  Terjadi kendala query ({dbError}). Pastikan tabel, kolom, dan
                  policy RLS sudah dijalankan di Supabase Dashboard → SQL
                  Editor serta konfigurasi{' '}
                  <code className="bg-amber-100 px-1.5 py-0.5 rounded font-mono">
                    .env.local
                  </code>{' '}
                  sudah sesuai.
                </p>
              </div>
            </div>
          )}

          {/* Mobile quick action bar for Admin */}
          {isAdmin && (
            <div className="flex md:hidden items-center gap-2">
              <button
                type="button"
                onClick={openCreateTask}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2.5 text-xs font-semibold text-white"
              >
                <Plus className="w-4 h-4" />
                Tambah Tugas / Link
              </button>
              <button
                type="button"
                onClick={() => setNotifModalOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-emerald-700"
              >
                <BellRing className="w-4 h-4" />
                Kirim Notif
              </button>
            </div>
          )}

          {/* Urgent Alert for Lecturer Absent -> Online */}
          {lecturerAbsentTasks.length > 0 && activeTab === 'dashboard' && (
            <div className="rounded-2xl border border-rose-200 bg-gradient-to-r from-rose-50 via-white to-amber-50/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
                  <AlertTriangle className="w-5 h-5" />
                </span>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-rose-600">
                    Pemberitahuan Kehadiran Dosen &amp; Kelas Online
                  </p>
                  <p className="text-sm font-semibold text-slate-800 mt-0.5">
                    {lecturerAbsentTasks[0].course_name} (
                    {lecturerAbsentTasks[0].course_code}) —{' '}
                    {lecturerAbsentTasks[0].lecturer_name} tidak hadir, kelas
                    diganti online
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {normalizeMeetingUrl(lecturerAbsentTasks[0].meeting_link) && (
                  <a
                    href={
                      normalizeMeetingUrl(
                        lecturerAbsentTasks[0].meeting_link
                      )!
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 hover:bg-sky-600 px-4 py-2 text-xs font-semibold text-white transition"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Gabung Online Sekarang
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setDetailTask(lecturerAbsentTasks[0])}
                  className="rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-700 transition cursor-pointer"
                >
                  Detail
                </button>
              </div>
            </div>
          )}

          {/* TAB: DASHBOARD */}
          {activeTab === 'dashboard' && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
              {/* Left / Main Column */}
              <div className="xl:col-span-8 space-y-5">
                {/* Classes & Tasks Card */}
                <section className="bg-white rounded-2xl border border-[#E7EFEA] p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)]">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h2 className="text-[15px] font-semibold text-slate-800">
                        Kelas &amp; Tugas Aktif
                      </h2>
                      <p className="text-xs text-slate-400">
                        {selectedDate
                          ? `Menampilkan agenda untuk tanggal ${selectedDate}`
                          : 'Informasi tugas kuliah, jadwal kelas, dan link meeting online'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('tasks')}
                      className="text-xs font-medium text-sky-600 hover:text-sky-700 cursor-pointer"
                    >
                      Lihat semua ({filteredTasks.length})
                    </button>
                  </div>

                  {filteredTasks.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center">
                      <p className="text-sm font-medium text-slate-600">
                        Belum ada tugas atau kelas yang cocok.
                      </p>
                      <p className="text-xs text-slate-400 mt-1">
                        {selectedDate
                          ? 'Coba reset filter tanggal di kalender.'
                          : isAdmin
                            ? 'Klik tombol di bawah untuk menambahkan tugas atau link meeting.'
                            : 'Tunggu admin kelas menambahkan informasi tugas atau link meeting.'}
                      </p>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={openCreateTask}
                          className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs font-semibold text-white transition cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                          Tambah Tugas / Link
                        </button>
                      )}
                    </div>
                  ) : (
                    <>
                      {/* Top 2 Featured Cards */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {featuredPrimary &&
                          renderFeaturedCard(
                            featuredPrimary,
                            featuredPrimary.class_status === 'lecturer_absent'
                              ? 'DIGANTI ONLINE'
                              : 'PRIORITAS / BERLANGSUNG',
                            'text-amber-600'
                          )}
                        {featuredSecondary &&
                          renderFeaturedCard(
                            featuredSecondary,
                            'AGENDA BERIKUTNYA',
                            'text-sky-600'
                          )}
                      </div>

                      {/* Happening Later / More Items + Admin Add Card */}
                      <div className="mt-5">
                        <p className="text-[11px] font-semibold tracking-wider uppercase text-slate-400 mb-3">
                          TUGAS &amp; JADWAL LAINNYA
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                          {compactTasks.map((task, idx) => {
                            const accent =
                              idx % 2 === 0
                                ? 'text-teal-600'
                                : 'text-pink-600'
                            const safeUrl = normalizeMeetingUrl(
                              task.meeting_link
                            )
                            return (
                              <div
                                key={task.id}
                                onClick={() => setDetailTask(task)}
                                className="rounded-xl border border-slate-100 bg-white hover:border-emerald-200 hover:shadow-sm p-3.5 transition cursor-pointer flex flex-col justify-between"
                              >
                                <div>
                                  <div className="flex items-start justify-between gap-2">
                                    <h4
                                      className={`text-sm font-semibold line-clamp-1 ${accent}`}
                                    >
                                      {task.course_name}
                                    </h4>
                                    <span className="shrink-0 rounded border border-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                                      {task.course_code}
                                    </span>
                                  </div>
                                  <p className="text-xs text-slate-700 font-medium mt-1 line-clamp-1">
                                    {task.title}
                                  </p>
                                  <p className="text-[11px] text-slate-400 mt-1">
                                    {task.time_range ||
                                      formatDateID(task.scheduled_date)}
                                  </p>
                                  <p className="text-[11px] font-medium text-slate-600 mt-0.5 truncate">
                                    {task.lecturer_name}
                                  </p>
                                </div>
                                {safeUrl && (
                                  <a
                                    href={safeUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    className="mt-2.5 inline-flex items-center gap-1 text-[11px] font-semibold text-sky-600 hover:underline"
                                  >
                                    <Video className="w-3 h-3" />
                                    Join Link Meeting
                                  </a>
                                )}
                              </div>
                            )
                          })}

                          {isAdmin && (
                            <button
                              type="button"
                              onClick={openCreateTask}
                              className="min-h-[116px] rounded-xl border border-dashed border-slate-300 bg-slate-50/50 hover:border-emerald-400 hover:bg-emerald-50/40 flex flex-col items-center justify-center gap-1.5 text-slate-500 hover:text-emerald-700 transition cursor-pointer p-4"
                            >
                              <Plus className="w-5 h-5" />
                              <span className="text-xs font-semibold">
                                Tambah Tugas / Link
                              </span>
                            </button>
                          )}
                        </div>
                      </div>
                    </>
                  )}
                </section>

                {/* Bottom Row: Notifications + Virtual Class / Meeting Summary */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {/* Notifications Summary Card */}
                  <section className="bg-white rounded-2xl border border-[#E7EFEA] p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)]">
                    <div className="flex items-center justify-between mb-4">
                      <h2 className="text-[15px] font-semibold text-slate-800">
                        Notifikasi Terbaru
                      </h2>
                      <button
                        type="button"
                        onClick={() => setActiveTab('notifications')}
                        className="text-xs font-medium text-sky-600 hover:text-sky-700 cursor-pointer"
                      >
                        Lihat notifikasi
                      </button>
                    </div>

                    <div className="space-y-3">
                      {notifications.length === 0 ? (
                        <p className="text-xs text-slate-400 py-4 text-center">
                          Belum ada pemberitahuan kelas.
                        </p>
                      ) : (
                        notifications.slice(0, 4).map((notif) => {
                          const meta =
                            NOTIF_CONFIG[notif.type] ?? NOTIF_CONFIG.pengumuman
                          const isUnread = !readSet.has(notif.id)
                          return (
                            <div
                              key={notif.id}
                              onClick={() => {
                                markOneRead(notif.id)
                                setActiveTab('notifications')
                              }}
                              className="flex items-start gap-3 rounded-xl p-2 hover:bg-slate-50 transition cursor-pointer"
                            >
                              <span
                                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold ${meta.iconBg}`}
                              >
                                {meta.letter}
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                  <p className="text-xs font-semibold text-slate-800 truncate">
                                    {notif.title}
                                  </p>
                                  {isUnread && (
                                    <span className="h-2 w-2 shrink-0 rounded-full bg-rose-500" />
                                  )}
                                </div>
                                <p className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">
                                  {notif.message}
                                </p>
                              </div>
                            </div>
                          )
                        })
                      )}
                    </div>
                  </section>

                  {/* Virtual Class / Meeting Availability Card */}
                  <section className="bg-white rounded-2xl border border-[#E7EFEA] p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)]">
                    <div className="flex items-center justify-between mb-4">
                      <h2 className="text-[15px] font-semibold text-slate-800">
                        Kesiapan Kelas Online
                      </h2>
                      <button
                        type="button"
                        onClick={() => setActiveTab('meetings')}
                        className="text-xs font-medium text-sky-600 hover:text-sky-700 cursor-pointer"
                      >
                        Lihat meeting
                      </button>
                    </div>

                    <div className="flex items-center gap-3 mb-4">
                      <div className="h-2.5 flex-1 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#1D8FE1] transition-all duration-300"
                          style={{ width: `${onlineCoveragePercent}%` }}
                        />
                      </div>
                      <span className="text-sm font-bold text-slate-800">
                        {onlineCoveragePercent}%
                      </span>
                    </div>

                    <div className="space-y-2.5">
                      {tasks.slice(0, 3).map((task) => {
                        const hasLink = Boolean(
                          normalizeMeetingUrl(task.meeting_link)
                        )
                        return (
                          <div
                            key={task.id}
                            className="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2 text-xs"
                          >
                            <span className="font-semibold text-slate-700">
                              {task.course_code}
                            </span>
                            <CheckCircle2
                              className={`w-4 h-4 ${
                                hasLink ? 'text-emerald-500' : 'text-slate-300'
                              }`}
                            />
                            <span className="text-slate-500">
                              Status:{' '}
                              <strong
                                className={
                                  task.class_status === 'lecturer_absent'
                                    ? 'text-rose-600'
                                    : hasLink
                                      ? 'text-emerald-600'
                                      : 'text-slate-600'
                                }
                              >
                                {task.class_status === 'lecturer_absent'
                                  ? 'Diganti Online'
                                  : hasLink
                                    ? 'Link Aktif'
                                    : 'Luring'}
                              </strong>
                            </span>
                          </div>
                        )
                      })}
                      {tasks.length === 0 && (
                        <p className="text-xs text-slate-400 text-center py-3">
                          Belum ada data kelas.
                        </p>
                      )}
                    </div>
                  </section>
                </div>
              </div>

              {/* Right Column: Calendar + Course / Task Notice */}
              <div className="xl:col-span-4 space-y-5">
                <CalendarWidget
                  tasks={tasks}
                  serverNowMs={serverNowMs}
                  selectedDate={selectedDate}
                  onSelectDate={setSelectedDate}
                  onViewSchedule={() => setActiveTab('tasks')}
                />

                <section className="bg-white rounded-2xl border border-[#E7EFEA] p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)]">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-[15px] font-semibold text-slate-800">
                      Ringkasan Tugas &amp; Info
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('tasks')}
                      className="text-xs font-medium text-sky-600 hover:text-sky-700 cursor-pointer"
                    >
                      Lihat semua
                    </button>
                  </div>

                  {/* Red-bordered notice box matching the reference UI */}
                  <div className="rounded-xl border border-rose-200 bg-rose-50/50 px-3.5 py-2.5 text-xs text-rose-700 flex items-start gap-2 mb-4">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
                    <span>
                      {lecturerAbsentTasks.length > 0
                        ? `Ada ${lecturerAbsentTasks.length} kelas yang dosennya berhalangan dan dialihkan ke online.`
                        : unreadNotifications.length > 0
                          ? `Anda memiliki ${unreadNotifications.length} pemberitahuan baru yang belum dibaca.`
                          : 'Semua jadwal & tugas kelas terpantau aman.'}
                    </span>
                  </div>

                  <div className="space-y-3">
                    {tasks.slice(0, 4).map((task, idx) => {
                      const tint =
                        idx % 2 === 0 ? 'bg-amber-50/70' : 'bg-indigo-50/70'
                      const titleColor =
                        idx % 2 === 0 ? 'text-amber-700' : 'text-indigo-700'
                      const safeUrl = normalizeMeetingUrl(task.meeting_link)
                      return (
                        <div
                          key={task.id}
                          className={`rounded-xl ${tint} p-3.5 flex items-center justify-between gap-3`}
                        >
                          <div className="min-w-0">
                            <p
                              className={`text-xs font-semibold truncate ${titleColor}`}
                            >
                              {task.course_name}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate mt-0.5">
                              {task.title}
                            </p>
                          </div>
                          {safeUrl ? (
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="shrink-0 rounded-lg bg-white border border-slate-200 hover:border-sky-300 px-3 py-1.5 text-[11px] font-semibold text-sky-600 transition"
                            >
                              JOIN
                            </a>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setDetailTask(task)}
                              className="shrink-0 rounded-lg bg-white border border-slate-200 hover:border-slate-300 px-3 py-1.5 text-[11px] font-semibold text-slate-600 transition cursor-pointer"
                            >
                              DETAIL
                            </button>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </section>
              </div>
            </div>
          )}

          {/* TAB: TASKS & CLASSES */}
          {activeTab === 'tasks' && (
            <section className="space-y-4">
              <div className="bg-white rounded-2xl border border-[#E7EFEA] p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      { id: 'all', label: 'Semua' },
                      { id: 'tugas', label: 'Tugas Kuliah' },
                      {
                        id: 'online_or_absent',
                        label: 'Online / Dosen Tidak Hadir',
                      },
                      { id: 'offline', label: 'Kelas Luring' },
                    ] as { id: TaskFilter; label: string }[]
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setTaskFilter(f.id)}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                        taskFilter === f.id
                          ? 'bg-[#E6F7F0] text-emerald-700'
                          : 'bg-slate-50 text-slate-500 hover:bg-slate-100'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                  {selectedDate && (
                    <button
                      type="button"
                      onClick={() => setSelectedDate(null)}
                      className="px-3 py-1.5 rounded-xl bg-amber-50 text-amber-700 text-xs font-semibold cursor-pointer"
                    >
                      Tanggal: {selectedDate} ×
                    </button>
                  )}
                </div>

                {isAdmin && (
                  <button
                    type="button"
                    onClick={openCreateTask}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs font-semibold text-white transition cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Tambah Tugas / Informasi
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {filteredTasks.map((task) => {
                  const statusInfo =
                    STATUS_CONFIG[task.class_status] ?? STATUS_CONFIG.upcoming
                  const safeUrl = normalizeMeetingUrl(task.meeting_link)
                  return (
                    <div
                      key={task.id}
                      className="bg-white rounded-2xl border border-[#E7EFEA] p-5 flex flex-col justify-between shadow-[0_2px_10px_rgba(15,23,42,0.03)]"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2.5">
                          <span className="rounded-md bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                            {task.course_code}
                          </span>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${statusInfo.badgeClass}`}
                          >
                            {statusInfo.shortLabel}
                          </span>
                        </div>

                        <h3 className="text-base font-semibold text-slate-800">
                          {task.title}
                        </h3>
                        <p
                          className={`text-xs font-medium mt-0.5 ${statusInfo.accentText}`}
                        >
                          {task.course_name} · {TASK_TYPE_LABELS[task.task_type]}
                        </p>

                        <p className="text-xs text-slate-500 mt-2.5 line-clamp-2">
                          {task.description || 'Tidak ada catatan tambahan.'}
                        </p>

                        <div className="mt-3 space-y-1 text-xs text-slate-500">
                          <p>Dosen: {task.lecturer_name}</p>
                          <p>
                            Jadwal: {formatDateID(task.scheduled_date)}{' '}
                            {task.time_range ? `· ${task.time_range}` : ''}
                          </p>
                          {task.deadline && (
                            <p className="text-amber-700 font-medium">
                              Deadline: {formatDateTimeID(task.deadline)}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="mt-4 pt-3 border-t border-slate-100 space-y-2">
                        <div className="flex items-center gap-2">
                          {safeUrl && (
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1D8FE1] hover:bg-[#167BC4] px-3 py-2 text-xs font-semibold text-white transition"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              JOIN MEETING
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => setDetailTask(task)}
                            className="flex-1 rounded-xl border border-slate-200 hover:bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition cursor-pointer"
                          >
                            Detail
                          </button>
                        </div>

                        {isAdmin && (
                          <div className="flex items-center gap-2">
                            {task.class_status !== 'lecturer_absent' && (
                              <button
                                type="button"
                                onClick={() =>
                                  void handleQuickSwitchOnline(task)
                                }
                                className="flex-1 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 transition cursor-pointer"
                              >
                                Tandai Dosen Tidak Hadir
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditTask(task)}
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                              title="Edit"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteTask(task.id)}
                              className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                              title="Hapus"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          )}

          {/* TAB: MEETING LINKS */}
          {activeTab === 'meetings' && (
            <section className="space-y-4">
              <div className="bg-white rounded-2xl border border-[#E7EFEA] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-800">
                    Daftar Link Meeting Kelas Online
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {isAdmin
                      ? 'Tambahkan atau perbarui link Zoom / Google Meet saat kelas online atau dosen berhalangan.'
                      : 'Klik tombol JOIN untuk langsung masuk ke ruang meeting yang telah dibagikan oleh admin.'}
                  </p>
                </div>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={openCreateTask}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs font-semibold text-white transition cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Tambah Link Meeting
                  </button>
                )}
              </div>

              {meetingTasks.length === 0 ? (
                <div className="bg-white rounded-2xl border border-dashed border-slate-200 p-10 text-center">
                  <Video className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="text-sm font-medium text-slate-600">
                    Belum ada link meeting yang tersedia.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {meetingTasks.map((task) => {
                    const safeUrl = normalizeMeetingUrl(task.meeting_link)
                    const statusInfo =
                      STATUS_CONFIG[task.class_status] ?? STATUS_CONFIG.online
                    return (
                      <div
                        key={task.id}
                        className="bg-white rounded-2xl border border-[#E7EFEA] p-5 flex flex-col justify-between gap-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)]"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <span className="rounded-md bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                              {task.course_code}
                            </span>
                            <span
                              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${statusInfo.badgeClass}`}
                            >
                              {statusInfo.label}
                            </span>
                          </div>
                          <h3 className="text-base font-semibold text-slate-800">
                            {task.course_name}
                          </h3>
                          <p className="text-xs text-slate-600 mt-0.5">
                            {task.title}
                          </p>
                          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                            <span>Dosen: {task.lecturer_name}</span>
                            <span>
                              {formatDateID(task.scheduled_date)} ·{' '}
                              {task.time_range || 'Sesuai jadwal'}
                            </span>
                          </div>
                          {safeUrl && (
                            <p className="mt-2.5 rounded-xl bg-sky-50/70 border border-sky-100 px-3 py-2 text-xs text-sky-700 truncate">
                              {safeUrl}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {safeUrl ? (
                            <>
                              <a
                                href={safeUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1D8FE1] hover:bg-[#167BC4] px-4 py-2.5 text-xs font-semibold text-white transition"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                JOIN MEETING
                              </a>
                              <button
                                type="button"
                                onClick={() => void handleCopyShare(task)}
                                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#10B981] hover:bg-[#059669] px-4 py-2.5 text-xs font-semibold text-white transition cursor-pointer"
                              >
                                <Copy className="w-3.5 h-3.5" />
                                Salin
                              </button>
                            </>
                          ) : (
                            <span className="text-xs text-amber-700 bg-amber-50 px-3 py-2 rounded-xl">
                              Admin belum menyertakan URL meeting
                            </span>
                          )}
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => openEditTask(task)}
                              className="rounded-xl border border-slate-200 hover:bg-slate-50 px-3 py-2.5 text-xs font-medium text-slate-700 cursor-pointer"
                            >
                              Ubah Link
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </section>
          )}

          {/* TAB: NOTIFICATIONS */}
          {activeTab === 'notifications' && (
            <section className="space-y-4">
              <div className="bg-white rounded-2xl border border-[#E7EFEA] p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      { id: 'all', label: 'Semua' },
                      { id: 'tugas_baru', label: 'Tugas Baru' },
                      { id: 'dosen_tidak_hadir', label: 'Dosen Tidak Hadir' },
                      { id: 'kelas_online', label: 'Kelas Online' },
                      { id: 'pengumuman', label: 'Pengumuman' },
                    ] as { id: NotifFilter; label: string }[]
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setNotifFilter(f.id)}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                        notifFilter === f.id
                          ? 'bg-[#E6F7F0] text-emerald-700'
                          : 'bg-slate-50 text-slate-500 hover:bg-slate-100'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  {unreadNotifications.length > 0 && (
                    <button
                      type="button"
                      onClick={markAllRead}
                      className="rounded-xl border border-slate-200 hover:bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-700 cursor-pointer"
                    >
                      Tandai semua dibaca
                    </button>
                  )}
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => setNotifModalOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs font-semibold text-white transition cursor-pointer"
                    >
                      <BellRing className="w-3.5 h-3.5" />
                      Buat Pemberitahuan
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-3">
                {filteredNotifications.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-dashed border-slate-200 p-10 text-center">
                    <Bell className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="text-sm font-medium text-slate-600">
                      Tidak ada pemberitahuan pada kategori ini.
                    </p>
                  </div>
                ) : (
                  filteredNotifications.map((notif) => {
                    const meta =
                      NOTIF_CONFIG[notif.type] ?? NOTIF_CONFIG.pengumuman
                    const isUnread = !readSet.has(notif.id)
                    const safeUrl = normalizeMeetingUrl(notif.meeting_link)

                    return (
                      <div
                        key={notif.id}
                        onClick={() => markOneRead(notif.id)}
                        className={`bg-white rounded-2xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition cursor-pointer ${
                          isUnread
                            ? 'border-emerald-200 bg-emerald-50/20 shadow-sm'
                            : 'border-[#E7EFEA]'
                        }`}
                      >
                        <div className="flex items-start gap-3.5">
                          <span
                            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-bold ${meta.iconBg}`}
                          >
                            {meta.letter}
                          </span>
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${meta.pillClass}`}
                              >
                                {meta.label}
                              </span>
                              {notif.course_code && (
                                <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                                  {notif.course_code}
                                </span>
                              )}
                              <span className="text-[11px] text-slate-400">
                                {relativeTimeID(notif.created_at, serverNowMs)}
                              </span>
                              {isUnread && (
                                <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-semibold text-white">
                                  Baru
                                </span>
                              )}
                            </div>
                            <h3 className="text-sm font-semibold text-slate-800 mt-1.5">
                              {notif.title}
                            </h3>
                            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                              {notif.message}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {safeUrl && (
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D8FE1] hover:bg-[#167BC4] px-3.5 py-2 text-xs font-semibold text-white transition"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              Join Meeting
                            </a>
                          )}
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                void handleDeleteNotification(notif.id)
                              }}
                              className="p-2 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                              title="Hapus pemberitahuan"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
            </section>
          )}

          {/* TAB: HELP / GUIDE */}
          {activeTab === 'help' && (
            <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="bg-white rounded-2xl border border-[#E7EFEA] p-6 space-y-3">
                <div className="flex items-center gap-2.5 text-emerald-700">
                  <ShieldCheck className="w-5 h-5" />
                  <h2 className="text-base font-semibold text-slate-800">
                    Peran Admin Kelas
                  </h2>
                </div>
                <ul className="space-y-2 text-xs text-slate-600 list-disc pl-5 leading-relaxed">
                  <li>
                    Menambahkan informasi tugas baru lengkap dengan mata kuliah,
                    dosen, deskripsi, dan deadline.
                  </li>
                  <li>
                    Menyertakan dan memperbarui <strong>Link Meeting</strong>{' '}
                    (Zoom / Google Meet) untuk perkuliahan online.
                  </li>
                  <li>
                    Mengubah status kelas menjadi{' '}
                    <strong>Dosen Tidak Hadir · Diganti Online</strong> beserta
                    notifikasi otomatis ke semua mahasiswa.
                  </li>
                </ul>
              </div>

              <div className="bg-white rounded-2xl border border-[#E7EFEA] p-6 space-y-3">
                <div className="flex items-center gap-2.5 text-sky-700">
                  <CalendarDays className="w-5 h-5" />
                  <h2 className="text-base font-semibold text-slate-800">
                    Peran Mahasiswa (User)
                  </h2>
                </div>
                <ul className="space-y-2 text-xs text-slate-600 list-disc pl-5 leading-relaxed">
                  <li>
                    Melihat seluruh daftar tugas kuliah, jadwal kelas, dan
                    kalender deadline.
                  </li>
                  <li>
                    Menerima pemberitahuan real-time jika ada tugas baru atau
                    dosen tidak hadir sehingga kelas diganti online.
                  </li>
                  <li>
                    Menekan tombol <strong>JOIN</strong> atau{' '}
                    <strong>SHARE</strong> untuk langsung bergabung ke link
                    meeting yang diberikan admin.
                  </li>
                </ul>
              </div>
            </section>
          )}
        </main>
      </div>

      {/* Modals */}
      {taskModalOpen && isAdmin && (
        <TaskModal
          initialTask={editingTask}
          userId={userId}
          onClose={() => setTaskModalOpen(false)}
          onSaved={refreshData}
        />
      )}

      {notifModalOpen && isAdmin && (
        <NotificationModal
          userId={userId}
          onClose={() => setNotifModalOpen(false)}
          onSaved={refreshData}
        />
      )}

      {detailTask && (
        <TaskDetailModal
          task={detailTask}
          isAdmin={isAdmin}
          onClose={() => setDetailTask(null)}
          onEdit={openEditTask}
          onDelete={(id) => void handleDeleteTask(id)}
        />
      )}
    </div>
  )
}
