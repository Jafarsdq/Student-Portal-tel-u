import type { Metadata } from 'next'
import { Geist, Geist_Mono } from 'next/font/google'
import './globals.css'

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
})

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
})

export const metadata: Metadata = {
  title: 'Student Portal · Pemberitahuan Tugas & Kelas Kampus',
  description:
    'Portal informasi tugas kuliah, jadwal kelas, link meeting online, dan pemberitahuan kehadiran dosen.',
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="id"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body
        suppressHydrationWarning
        className="min-h-full flex flex-col bg-[#F4F7F6] text-slate-800 font-sans"
      >
        {children}
      </body>
    </html>
  )
}
