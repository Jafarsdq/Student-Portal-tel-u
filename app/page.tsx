import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import { Suspense } from 'react'
import { StudentPortalDashboard } from '@/components/StudentPortalDashboard'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import type { NotificationItem, Profile, TaskItem } from '@/types/database'

function getRequestTimestamp(): number {
  return Date.now()
}

async function PortalDataLoader() {
  await connection()
  const serverNowMs = getRequestTimestamp()
  const supabase = await createServerSupabaseClient()

  let userId: string | null = null
  let userEmail = ''

  const { data: claimsData } = await supabase.auth.getClaims()
  if (claimsData?.claims?.sub) {
    userId = claimsData.claims.sub
    userEmail =
      typeof claimsData.claims.email === 'string'
        ? claimsData.claims.email
        : ''
  } else {
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (user) {
      userId = user.id
      userEmail = user.email ?? ''
    }
  }

  if (!userId) {
    redirect('/login')
  }

  const [profileRes, tasksRes, notifsRes, readsRes] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
    supabase
      .from('tasks')
      .select('*')
      .order('scheduled_date', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: false }),
    supabase
      .from('notifications')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50),
    supabase
      .from('notification_reads')
      .select('notification_id')
      .eq('user_id', userId),
  ])

  const dbError =
    tasksRes.error?.message ||
    notifsRes.error?.message ||
    profileRes.error?.message ||
    null

  const initialReadIds = (readsRes.data ?? []).map(
    (row: { notification_id: string }) => row.notification_id
  )

  return (
    <StudentPortalDashboard
      key={userId}
      userId={userId}
      userEmail={userEmail}
      serverNowMs={serverNowMs}
      initialProfile={(profileRes.data as Profile | null) ?? null}
      initialTasks={(tasksRes.data as TaskItem[] | null) ?? []}
      initialNotifications={
        (notifsRes.data as NotificationItem[] | null) ?? []
      }
      initialReadIds={initialReadIds}
      initialDbError={dbError}
    />
  )
}

function DashboardSkeleton() {
  return (
    <div className="min-h-screen bg-[#F4F7F6] flex items-center justify-center p-6">
      <div className="bg-white rounded-2xl border border-[#E7EFEA] px-6 py-5 shadow-sm flex items-center gap-3 text-sm text-slate-600">
        <span className="h-4 w-4 rounded-full border-2 border-emerald-500 border-t-transparent animate-spin" />
        Memuat Student Portal...
      </div>
    </div>
  )
}

export default function HomePage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <PortalDataLoader />
    </Suspense>
  )
}
