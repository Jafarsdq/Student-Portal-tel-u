'use client'

import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toLocalDateKey } from './portal-utils'
import type { TaskItem } from '@/types/database'

interface CalendarWidgetProps {
  tasks: TaskItem[]
  serverNowMs: number
  selectedDate: string | null
  onSelectDate: (dateKey: string | null) => void
  onViewSchedule: () => void
}

const WEEKDAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']

export function CalendarWidget({
  tasks,
  serverNowMs,
  selectedDate,
  onSelectDate,
  onViewSchedule,
}: CalendarWidgetProps) {
  const [viewDate, setViewDate] = useState(() => {
    const now = new Date(serverNowMs)
    return new Date(now.getFullYear(), now.getMonth(), 1)
  })

  const todayKey = useMemo(
    () => toLocalDateKey(new Date(serverNowMs)),
    [serverNowMs]
  )

  const eventDateSet = useMemo(() => {
    const set = new Set<string>()
    for (const task of tasks) {
      if (task.scheduled_date) {
        set.add(task.scheduled_date.slice(0, 10))
      }
      if (task.deadline) {
        const d = new Date(task.deadline)
        if (!Number.isNaN(d.getTime())) {
          set.add(toLocalDateKey(d))
        }
      }
    }
    return set
  }, [tasks])

  const monthLabel = useMemo(
    () =>
      new Intl.DateTimeFormat('id-ID', {
        month: 'long',
        year: 'numeric',
      }).format(viewDate),
    [viewDate]
  )

  const calendarDays = useMemo(() => {
    const year = viewDate.getFullYear()
    const month = viewDate.getMonth()
    const firstDayOfWeek = new Date(year, month, 1).getDay()
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    const prevMonthDays = new Date(year, month, 0).getDate()

    const cells: { date: Date; key: string; inCurrentMonth: boolean }[] = []

    for (let i = firstDayOfWeek - 1; i >= 0; i--) {
      const d = new Date(year, month - 1, prevMonthDays - i)
      cells.push({ date: d, key: toLocalDateKey(d), inCurrentMonth: false })
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const d = new Date(year, month, day)
      cells.push({ date: d, key: toLocalDateKey(d), inCurrentMonth: true })
    }

    const remaining = 42 - cells.length
    for (let day = 1; day <= remaining; day++) {
      const d = new Date(year, month + 1, day)
      cells.push({ date: d, key: toLocalDateKey(d), inCurrentMonth: false })
    }

    return cells
  }, [viewDate])

  const shiftMonth = (delta: number) => {
    setViewDate(
      (prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1)
    )
  }

  return (
    <section className="bg-white rounded-2xl border border-[#E7EFEA] p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)]">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-[15px] font-semibold text-slate-800">Kalender</h2>
        <button
          type="button"
          onClick={onViewSchedule}
          className="text-xs font-medium text-sky-600 hover:text-sky-700 transition cursor-pointer"
        >
          Lihat jadwal
        </button>
      </div>

      <div className="flex items-center justify-between mb-3 px-1">
        <button
          type="button"
          onClick={() => shiftMonth(-1)}
          aria-label="Bulan sebelumnya"
          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 transition cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <span className="text-sm font-semibold text-slate-700 capitalize">
          {monthLabel}
        </span>
        <button
          type="button"
          onClick={() => shiftMonth(1)}
          aria-label="Bulan berikutnya"
          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 transition cursor-pointer"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-y-1 text-center">
        {WEEKDAYS.map((day) => (
          <div
            key={day}
            className="text-[11px] font-medium text-slate-400 py-1.5"
          >
            {day}
          </div>
        ))}

        {calendarDays.map(({ date, key, inCurrentMonth }) => {
          const isToday = key === todayKey
          const isSelected = key === selectedDate
          const hasEvent = eventDateSet.has(key)

          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelectDate(isSelected ? null : key)}
              className={`relative mx-auto flex h-8 w-8 flex-col items-center justify-center rounded-full text-xs transition cursor-pointer ${
                isSelected
                  ? 'bg-emerald-500 text-white font-semibold shadow-sm'
                  : isToday
                    ? 'bg-emerald-100 text-emerald-700 font-semibold'
                    : inCurrentMonth
                      ? 'text-slate-700 hover:bg-slate-100'
                      : 'text-slate-300 hover:bg-slate-50'
              }`}
            >
              <span>{date.getDate()}</span>
              {hasEvent && (
                <span
                  className={`absolute bottom-1 h-1 w-1 rounded-full ${
                    isSelected ? 'bg-white' : 'bg-emerald-500'
                  }`}
                />
              )}
            </button>
          )
        })}
      </div>

      {selectedDate && (
        <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
          <span className="text-slate-500">
            Filter tanggal:{' '}
            <strong className="text-slate-700">{selectedDate}</strong>
          </span>
          <button
            type="button"
            onClick={() => onSelectDate(null)}
            className="text-emerald-600 hover:text-emerald-700 font-medium cursor-pointer"
          >
            Reset
          </button>
        </div>
      )}
    </section>
  )
}
