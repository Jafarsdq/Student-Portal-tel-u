'use client'

import { BookOpen, Eye, EyeOff, Info, Loader2, Lock, Mail } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { createClient } from '@/lib/supabase/client'

const emptySubscribe = () => () => {}

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [redirecting, setRedirecting] = useState(false)
  const [activeEmail, setActiveEmail] = useState<string | null>(null)
  const isMounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  )
  const router = useRouter()

  useEffect(() => {
    const supabase = createClient()
    void supabase.auth.getSession().then(({ data }) => {
      setActiveEmail(data.session?.user?.email ?? null)
    })
  }, [])

  const handleLogoutCurrent = async () => {
    const supabase = createClient()
    await supabase.auth.signOut({ scope: 'local' })
    setActiveEmail(null)
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    if (loading || redirecting) return
    setError('')
    setLoading(true)

    try {
      const supabase = createClient()
      if (activeEmail) {
        await supabase.auth.signOut({ scope: 'local' })
      }
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      })

      if (authError) {
        const lower = authError.message.toLowerCase()
        if (lower.includes('rate limit') || lower.includes('too many')) {
          setError(
            'Server login sedang padat (rate limit). Tunggu beberapa detik lalu coba lagi.'
          )
        } else {
          setError('Email atau password salah: ' + authError.message)
        }
        setLoading(false)
        return
      }

      setRedirecting(true)
      router.replace('/')
      if (activeEmail) {
        router.refresh()
      }
    } catch {
      setError('Koneksi ke server sedang sibuk. Silakan coba lagi.')
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F4F7F6] px-4 py-10">
      <div className="w-full max-w-md bg-white rounded-3xl border border-[#E7EFEA] shadow-[0_10px_30px_rgba(15,23,42,0.05)] p-8">
        <div className="flex flex-col items-center text-center mb-7">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500 text-white shadow-sm mb-3">
            <BookOpen className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold text-slate-800">Student Portal</h1>
          <p className="text-sm text-slate-500 mt-1">
            Portal Pemberitahuan Tugas, Jadwal &amp; Meeting Kelas
          </p>
        </div>

        {isMounted ? (
          <form onSubmit={handleLogin} className="space-y-4">
            {activeEmail && !redirecting && (
              <div className="rounded-xl border border-sky-200 bg-sky-50/80 p-3.5 text-xs text-sky-900 space-y-2.5">
                <div className="flex items-start gap-2">
                  <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                  <p className="leading-relaxed">
                    Browser ini sedang login sebagai{' '}
                    <strong className="break-all">{activeEmail}</strong>. Untuk
                    membuka Admin &amp; Mahasiswa bersamaan, gunakan jendela{' '}
                    <strong>Incognito</strong> atau profil browser lain.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => router.replace('/')}
                    className="flex-1 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-semibold py-1.5 px-3 transition cursor-pointer"
                  >
                    Buka Dashboard
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleLogoutCurrent()}
                    className="rounded-lg border border-sky-200 bg-white hover:bg-sky-100 text-sky-700 font-semibold py-1.5 px-3 transition cursor-pointer"
                  >
                    Keluar
                  </button>
                </div>
              </div>
            )}

            {error && (
              <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 px-3.5 py-2.5 rounded-xl">
                {error}
              </div>
            )}

            <div>
              <label
                htmlFor="email"
                className="block text-xs font-semibold text-slate-600 mb-1.5"
              >
                Email Kampus / Kelas
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@kampus.ac.id"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 transition"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-xs font-semibold text-slate-600 mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={
                    showPassword ? 'Sembunyikan password' : 'Lihat password'
                  }
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || redirecting}
              className="w-full inline-flex items-center justify-center gap-2 bg-[#10B981] hover:bg-[#059669] disabled:opacity-60 text-white font-semibold text-sm py-2.5 rounded-xl transition cursor-pointer mt-2"
            >
              {(loading || redirecting) && (
                <Loader2 className="w-4 h-4 animate-spin" />
              )}
              {redirecting
                ? 'Membuka Dashboard...'
                : loading
                  ? 'Memverifikasi...'
                  : 'Masuk ke Portal'}
            </button>
          </form>
        ) : (
          <div className="space-y-4 animate-pulse" aria-hidden="true">
            <div className="h-[62px] rounded-xl bg-slate-100" />
            <div className="h-[62px] rounded-xl bg-slate-100" />
            <div className="h-[42px] rounded-xl bg-emerald-100 mt-2" />
          </div>
        )}

        <p className="text-[11px] text-center text-slate-400 mt-6 leading-relaxed">
          Gunakan akun Mahasiswa atau Admin yang telah didaftarkan oleh pengurus
          kelas / kampus.
        </p>
      </div>
    </div>
  )
}
