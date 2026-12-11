'use client';

import React, { useState, useMemo, useEffect } from 'react';
import {
  Calendar,
  MapPin,
  Clock,
  Search,
  Filter,
  CalendarRange,
  X,
  Loader2,
} from 'lucide-react';

export interface PublicEvent {
  id: string | number;
  title: string;
  category: 'barangay' | 'sk';
  categoryLabel?: string;
  content: string;
  location: string;
  event_date: string; // YYYY-MM-DD
  display_date: string;
  time: string;
  isFeatured?: boolean;
}

const FALLBACK_EVENTS: PublicEvent[] = [
  {
    id: 1,
    title: 'General Barangay Assembly & State of the Barangay Address (SOBA)',
    category: 'barangay',
    categoryLabel: 'General Assembly',
    content:
      'Mandatory assembly for all residents of Barangay Onse to discuss local projects, budget utilization, peace and order, and upcoming community programs for 2026.',
    location: 'Barangay Onse Covered Court',
    event_date: '2026-09-15',
    display_date: 'September 15, 2026',
    time: '9:00 AM - 12:00 PM',
  },
  {
    id: 2,
    title: 'SK Inter-Barangay Basketball League & Youth Sportsfest 2026',
    category: 'sk',
    categoryLabel: 'Youth & Sports',
    content:
      'Annual youth sports tournament featuring basketball, volleyball, and e-sports tournaments with scholarship awards for outstanding student-athletes.',
    location: 'San Juan Sports Complex & Onse Court',
    event_date: '2026-09-20',
    display_date: 'September 20, 2026',
    time: '2:00 PM - 6:00 PM',
  },
  {
    id: 3,
    title: 'Free Anti-Rabies Vaccination & Pet Microchipping Drive',
    category: 'barangay',
    categoryLabel: 'Health & Wellness',
    content:
      'Free pet immunization campaign in partnership with the San Juan City Veterinary Office. Bring your cats and dogs for free vaccination and health check.',
    location: 'Barangay Onse Multi-Purpose Hall',
    event_date: '2026-09-28',
    display_date: 'September 28, 2026',
    time: '8:00 AM - 3:00 PM',
  },
  {
    id: 4,
    title: 'SK Digital Literacy & AI Coding Workshop for Onse Youth',
    category: 'sk',
    categoryLabel: 'Youth & Sports',
    content:
      'Free workshop series on computer basics, modern web skills, and safe digital citizenship for high school and college students in Barangay Onse.',
    location: 'Onse Youth Center / DigiParc',
    event_date: '2026-10-05',
    display_date: 'October 5, 2026',
    time: '1:00 PM - 5:00 PM',
  },
  {
    id: 5,
    title: 'Community Clean-Up Drive & Dengue Vector Control',
    category: 'barangay',
    categoryLabel: 'Environmental & DRRM',
    content:
      'Barangay-wide sanitation initiative and larvicide application to prevent dengue and maintain clean streets and waterways across Barangay Onse.',
    location: 'Assembly at Barangay Hall',
    event_date: '2026-10-12',
    display_date: 'October 12, 2026',
    time: '6:00 AM - 10:00 AM',
  },
];

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function parseYmd(ymd: string): { year: number; month: number; day: number } {
  const parts = (ymd || '').split('-');
  if (parts.length !== 3) {
    return { year: 0, month: 0, day: 0 };
  }
  return {
    year: parseInt(parts[0], 10) || 0,
    month: parseInt(parts[1], 10) || 0, // 1-12
    day: parseInt(parts[2], 10) || 0,
  };
}

function toYm(year: number, monthZeroIndexed: number): string {
  return `${year}-${String(monthZeroIndexed + 1).padStart(2, '0')}`;
}

function toYmd(year: number, monthZeroIndexed: number, day: number): string {
  return `${year}-${String(monthZeroIndexed + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

type DateFilterMode = 'all' | 'month' | 'date' | 'range';

export default function EventsPage() {
  const [events, setEvents] = useState<PublicEvent[]>(FALLBACK_EVENTS);
  const [isLoading, setIsLoading] = useState(true);

  const [selectedCategory, setSelectedCategory] = useState<'all' | 'barangay' | 'sk'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFilterMode, setDateFilterMode] = useState<DateFilterMode>('all');
  const [selectedMonthNum, setSelectedMonthNum] = useState<string>('');
  const [selectedYear, setSelectedYear] = useState<number>(2026);
  const [filterMonth, setFilterMonth] = useState<string>('2026-09');
  const [filterExactDate, setFilterExactDate] = useState<string>('');
  const [filterStartDate, setFilterStartDate] = useState<string>('');
  const [filterEndDate, setFilterEndDate] = useState<string>('');

  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [currentDate, setCurrentDate] = useState(() => new Date(2026, 8, 1)); // September 2026
  const [selectedStory, setSelectedStory] = useState<PublicEvent | null>(null);

  useEffect(() => {
    let active = true;
    async function loadEvents() {
      setIsLoading(true);
      try {
        const res = await fetch('/api/events', { cache: 'no-store' });
        const data = await res.json();
        if (active && res.ok && data.success && Array.isArray(data.events) && data.events.length > 0) {
          setEvents(data.events);
          const firstParts = parseYmd(data.events[0].event_date);
          if (firstParts.year > 0 && firstParts.month > 0) {
            setCurrentDate(new Date(firstParts.year, firstParts.month - 1, 1));
            setSelectedYear(firstParts.year);
            setFilterMonth(`${firstParts.year}-${String(firstParts.month).padStart(2, '0')}`);
          }
        }
      } catch {
        // Keep FALLBACK_EVENTS on transient network errors
      } finally {
        if (active) setIsLoading(false);
      }
    }
    loadEvents();
    return () => {
      active = false;
    };
  }, []);

  const availableYears = useMemo(() => {
    const yearSet = new Set<number>([2025, 2026, 2027]);
    for (const ev of events) {
      const p = parseYmd(ev.event_date);
      if (p.year > 0) yearSet.add(p.year);
    }
    return Array.from(yearSet).sort((a, b) => a - b);
  }, [events]);

  const currentYear = currentDate.getFullYear();
  const currentMonth = currentDate.getMonth(); // 0-11
  const currentYm = toYm(currentYear, currentMonth);
  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
  const firstDayOfMonth = new Date(currentYear, currentMonth, 1).getDay();

  const isRangeInvalid =
    dateFilterMode === 'range' &&
    Boolean(filterStartDate) &&
    Boolean(filterEndDate) &&
    filterStartDate > filterEndDate;

  const hasActiveFilters =
    selectedCategory !== 'all' ||
    searchQuery.trim() !== '' ||
    dateFilterMode !== 'all';

  const handleClearAllFilters = () => {
    setSelectedCategory('all');
    setSearchQuery('');
    setDateFilterMode('all');
    setSelectedMonthNum('');
    setFilterExactDate('');
    setFilterStartDate('');
    setFilterEndDate('');
    setSelectedDay(null);
  };

  const handleMonthDropdownChange = (val: string) => {
    if (!val) {
      setSelectedMonthNum('');
      setDateFilterMode('all');
      setSelectedDay(null);
      return;
    }
    const monthInt = parseInt(val, 10);
    setSelectedMonthNum(val);
    setFilterMonth(`${selectedYear}-${val}`);
    setDateFilterMode('month');
    setSelectedDay(null);
    setCurrentDate(new Date(selectedYear, monthInt - 1, 1));
  };

  const handleYearDropdownChange = (newYear: number) => {
    setSelectedYear(newYear);
    setCurrentDate(new Date(newYear, currentMonth, 1));
    if (selectedMonthNum) {
      setFilterMonth(`${newYear}-${selectedMonthNum}`);
      setDateFilterMode('month');
    }
  };

  const handleDateModeChange = (mode: DateFilterMode) => {
    setDateFilterMode(mode);
    if (mode === 'month') {
      setSelectedDay(null);
      if (!selectedMonthNum) {
        const mm = String(currentMonth + 1).padStart(2, '0');
        setSelectedMonthNum(mm);
        setSelectedYear(currentYear);
        setFilterMonth(`${currentYear}-${mm}`);
      } else {
        const [y, m] = filterMonth.split('-').map(Number);
        if (y && m) setCurrentDate(new Date(y, m - 1, 1));
      }
    } else if (mode === 'date') {
      setSelectedMonthNum('');
      if (filterExactDate) {
        const p = parseYmd(filterExactDate);
        if (p.year && p.month && p.day) {
          setCurrentDate(new Date(p.year, p.month - 1, 1));
          setSelectedYear(p.year);
          setSelectedDay(p.day);
        }
      }
    } else {
      setSelectedMonthNum('');
      setSelectedDay(null);
    }
  };

  const handleMonthInputChange = (ym: string) => {
    setFilterMonth(ym);
    setDateFilterMode('month');
    setSelectedDay(null);
    const [y, m] = ym.split('-').map(Number);
    if (y && m) {
      setSelectedYear(y);
      setSelectedMonthNum(String(m).padStart(2, '0'));
      setCurrentDate(new Date(y, m - 1, 1));
    }
  };

  const handleExactDateInputChange = (ymd: string) => {
    setFilterExactDate(ymd);
    setSelectedMonthNum('');
    if (ymd) {
      setDateFilterMode('date');
      const p = parseYmd(ymd);
      if (p.year && p.month && p.day) {
        setCurrentDate(new Date(p.year, p.month - 1, 1));
        setSelectedYear(p.year);
        setSelectedDay(p.day);
      }
    } else {
      setSelectedDay(null);
      setDateFilterMode('all');
    }
  };

  const handleCalendarDayClick = (day: number) => {
    if (selectedDay === day && dateFilterMode === 'date') {
      setSelectedDay(null);
      setFilterExactDate('');
      setSelectedMonthNum('');
      setDateFilterMode('all');
    } else {
      const ymd = toYmd(currentYear, currentMonth, day);
      setSelectedDay(day);
      setFilterExactDate(ymd);
      setSelectedMonthNum('');
      setDateFilterMode('date');
    }
  };

  const handleCalendarMonthShift = (delta: number) => {
    const next = new Date(currentYear, currentMonth + delta, 1);
    setCurrentDate(next);
    setSelectedYear(next.getFullYear());
    setSelectedDay(null);
    if (dateFilterMode === 'month') {
      const nextYm = toYm(next.getFullYear(), next.getMonth());
      setFilterMonth(nextYm);
      setSelectedMonthNum(String(next.getMonth() + 1).padStart(2, '0'));
    }
  };

  const handleFilterDisplayedMonth = () => {
    const mm = String(currentMonth + 1).padStart(2, '0');
    setSelectedYear(currentYear);
    setSelectedMonthNum(mm);
    setFilterMonth(currentYm);
    setDateFilterMode('month');
    setSelectedDay(null);
  };

  const categoryScopedEvents = useMemo(() => {
    return selectedCategory === 'all'
      ? events
      : events.filter((item) => item.category === selectedCategory);
  }, [events, selectedCategory]);

  const visibleEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return categoryScopedEvents.filter((item) => {
      if (q) {
        const hay = `${item.title} ${item.content} ${item.location} ${item.categoryLabel || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      if (dateFilterMode === 'month' && filterMonth) {
        return item.event_date.startsWith(filterMonth);
      }
      if (dateFilterMode === 'date' && filterExactDate) {
        return item.event_date === filterExactDate;
      }
      if (dateFilterMode === 'range') {
        if (isRangeInvalid) return false;
        if (filterStartDate && item.event_date < filterStartDate) return false;
        if (filterEndDate && item.event_date > filterEndDate) return false;
      }
      return true;
    });
  }, [
    categoryScopedEvents,
    searchQuery,
    dateFilterMode,
    filterMonth,
    filterExactDate,
    filterStartDate,
    filterEndDate,
    isRangeInvalid,
  ]);

  const activeFilterSummary = useMemo(() => {
    if (dateFilterMode === 'month' && filterMonth) {
      const [y, m] = filterMonth.split('-').map(Number);
      if (y && m) return `Month: ${MONTH_NAMES[m - 1]} ${y}`;
    }
    if (dateFilterMode === 'date' && filterExactDate) {
      return `Date: ${filterExactDate}`;
    }
    if (dateFilterMode === 'range' && (filterStartDate || filterEndDate)) {
      return `Range: ${filterStartDate || 'Start'} to ${filterEndDate || 'Present'}`;
    }
    return null;
  }, [dateFilterMode, filterMonth, filterExactDate, filterStartDate, filterEndDate]);

  return (
    <div className="min-h-screen bg-[#FDF8F6] dark:bg-[#070D18] text-slate-900 dark:text-slate-100 pt-32 md:pt-40 pb-20 px-6 lg:px-10 font-sans transition-colors duration-200">
      <div className="max-w-7xl mx-auto">
        {/* Header Section */}
        <header className="mb-12 text-center">
          <div>
            <h1 className="text-5xl md:text-6xl font-black text-slate-900 dark:text-white tracking-tighter uppercase mb-4">
              Barangay <span className="text-[#9C2007] dark:text-rose-500">Events &amp; News</span>
            </h1>
            <p className="text-slate-500 dark:text-slate-400 font-bold uppercase text-[10px] tracking-[0.4em] mb-2">
              Community Assemblies, Projects &amp; Youth Activities
            </p>
            <div className="h-1 w-20 bg-[#9C2007] mx-auto rounded-full"></div>
          </div>
        </header>

        {/* Category Filters */}
        <div className="flex flex-wrap justify-center gap-3 mb-8">
          {[
            { key: 'all', label: 'All Activities' },
            { key: 'barangay', label: 'Barangay Council' },
            { key: 'sk', label: 'SK Youth Programs' },
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => {
                setSelectedCategory(tab.key as 'all' | 'barangay' | 'sk');
              }}
              className={`px-7 py-3 rounded-full font-black text-xs uppercase tracking-wider transition shadow-sm cursor-pointer ${
                selectedCategory === tab.key
                  ? 'bg-[#9C2007] text-white shadow-lg shadow-[#9C2007]/20'
                  : 'bg-white dark:bg-[#0E1B33] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#152747] border border-slate-200 dark:border-blue-900/50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Custom Date & Month Filter Toolbar */}
        <div className="bg-white dark:bg-[#0E1B33] p-5 sm:p-6 rounded-[2rem] shadow-lg border border-slate-100 dark:border-blue-900/50 mb-10 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            {/* Search Box */}
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search events, announcements, or venues..."
                aria-label="Search events and announcements"
                className="w-full pl-10 pr-9 py-2.5 bg-slate-50 dark:bg-[#152747] border border-slate-200 dark:border-blue-900/50 rounded-2xl text-xs text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-[#9C2007]/40"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Always-Visible Month & Year Dropdowns + Date Filter Mode Pills */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mr-1">
                <CalendarRange className="w-3.5 h-3.5 text-[#9C2007] dark:text-rose-400" />
                Month:
              </span>
              <select
                value={dateFilterMode === 'month' ? selectedMonthNum : ''}
                onChange={(e) => handleMonthDropdownChange(e.target.value)}
                aria-label="Filter by month"
                className="px-3.5 py-2 bg-slate-50 dark:bg-[#152747] border border-slate-200 dark:border-blue-900/60 rounded-xl text-xs font-bold text-slate-800 dark:text-white outline-none focus:ring-2 focus:ring-[#9C2007]/40 cursor-pointer"
              >
                <option value="">All Months</option>
                {MONTH_NAMES.map((mName, idx) => {
                  const mm = String(idx + 1).padStart(2, '0');
                  return (
                    <option key={mm} value={mm}>
                      {mName}
                    </option>
                  );
                })}
              </select>

              <select
                value={selectedYear}
                onChange={(e) => handleYearDropdownChange(Number(e.target.value))}
                aria-label="Filter by year"
                className="px-3 py-2 bg-slate-50 dark:bg-[#152747] border border-slate-200 dark:border-blue-900/60 rounded-xl text-xs font-bold text-slate-800 dark:text-white outline-none focus:ring-2 focus:ring-[#9C2007]/40 cursor-pointer"
              >
                {availableYears.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>

              <div className="h-5 w-px bg-slate-200 dark:bg-blue-900/50 hidden sm:block mx-1" />

              {(
                [
                  { id: 'all', label: 'All Dates' },
                  { id: 'range', label: 'Custom Range' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleDateModeChange(m.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                    dateFilterMode === m.id
                      ? 'bg-[#9C2007] text-white shadow-sm'
                      : 'bg-slate-100 dark:bg-[#152747] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-[#1C335C]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Conditional Date / Month / Range Inputs + Active Status Row */}
          {(dateFilterMode !== 'all' || hasActiveFilters) && (
            <div className="pt-4 border-t border-slate-100 dark:border-blue-900/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3">
                {dateFilterMode === 'month' && (
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300">
                    <span>Month:</span>
                    <input
                      type="month"
                      value={filterMonth}
                      onChange={(e) => handleMonthInputChange(e.target.value)}
                      className="px-3 py-2 bg-slate-50 dark:bg-[#152747] border border-slate-200 dark:border-blue-900/60 rounded-xl text-xs font-semibold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-[#9C2007]/40"
                    />
                  </label>
                )}

                {dateFilterMode === 'date' && (
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300">
                    <span>Exact Date:</span>
                    <input
                      type="date"
                      value={filterExactDate}
                      onChange={(e) => handleExactDateInputChange(e.target.value)}
                      className="px-3 py-2 bg-slate-50 dark:bg-[#152747] border border-slate-200 dark:border-blue-900/60 rounded-xl text-xs font-semibold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-[#9C2007]/40"
                    />
                  </label>
                )}

                {dateFilterMode === 'range' && (
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300">
                      <span>From:</span>
                      <input
                        type="date"
                        value={filterStartDate}
                        onChange={(e) => setFilterStartDate(e.target.value)}
                        className="px-3 py-2 bg-slate-50 dark:bg-[#152747] border border-slate-200 dark:border-blue-900/60 rounded-xl text-xs font-semibold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-[#9C2007]/40"
                      />
                    </label>
                    <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300">
                      <span>To:</span>
                      <input
                        type="date"
                        value={filterEndDate}
                        onChange={(e) => setFilterEndDate(e.target.value)}
                        className="px-3 py-2 bg-slate-50 dark:bg-[#152747] border border-slate-200 dark:border-blue-900/60 rounded-xl text-xs font-semibold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-[#9C2007]/40"
                      />
                    </label>
                    {isRangeInvalid && (
                      <span className="text-xs font-bold text-rose-600 dark:text-rose-400">
                        Start date must be on or before end date.
                      </span>
                    )}
                  </div>
                )}

                {activeFilterSummary && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-rose-50 dark:bg-rose-950/60 text-[#9C2007] dark:text-rose-300 border border-rose-200 dark:border-rose-800/50 text-[11px] font-black">
                    <Filter className="w-3 h-3" />
                    {activeFilterSummary}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-3 self-end sm:self-auto">
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                  Showing {visibleEvents.length} of {events.length} events
                </span>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleClearAllFilters}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#152747] hover:bg-slate-200 dark:hover:bg-[#1C335C] text-xs font-black text-[#9C2007] dark:text-rose-400 transition cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    Clear Filters
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-12">
          {/* Interactive Event Calendar */}
          <div className="lg:col-span-1">
            <div className="bg-white dark:bg-[#0E1B33] p-8 rounded-[3.5rem] shadow-xl border border-slate-100 dark:border-blue-900/50 sticky top-28">
              <div className="flex items-center justify-between mb-6">
                <h2 className="font-black text-slate-900 dark:text-white text-lg uppercase tracking-tight">
                  {MONTH_NAMES[currentMonth]} {currentYear}
                </h2>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleCalendarMonthShift(-1)}
                    aria-label="Previous month"
                    className="w-8 h-8 rounded-full bg-slate-100 dark:bg-[#152747] flex items-center justify-center font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-[#1C335C] transition cursor-pointer"
                  >
                    &larr;
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCalendarMonthShift(1)}
                    aria-label="Next month"
                    className="w-8 h-8 rounded-full bg-slate-100 dark:bg-[#152747] flex items-center justify-center font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-[#1C335C] transition cursor-pointer"
                  >
                    &rarr;
                  </button>
                </div>
              </div>

              {/* Day names */}
              <div className="grid grid-cols-7 gap-1 text-center mb-3">
                {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, idx) => (
                  <span key={idx} className="text-[10px] font-black text-slate-400 dark:text-slate-500">
                    {d}
                  </span>
                ))}
              </div>

              {/* Calendar Grid */}
              <div className="grid grid-cols-7 gap-1 text-center">
                {Array.from({ length: firstDayOfMonth }).map((_, i) => (
                  <div key={`empty-${i}`} className="p-2"></div>
                ))}
                {Array.from({ length: daysInMonth }).map((_, i) => {
                  const day = i + 1;
                  const cellYmd = toYmd(currentYear, currentMonth, day);
                  const hasEvents = categoryScopedEvents.some((e) => e.event_date === cellYmd);
                  const isSelected =
                    (dateFilterMode === 'date' && filterExactDate === cellYmd) ||
                    (selectedDay === day && dateFilterMode === 'date');

                  return (
                    <button
                      type="button"
                      key={day}
                      onClick={() => handleCalendarDayClick(day)}
                      className={`p-2 rounded-xl text-xs font-bold transition flex flex-col items-center justify-center cursor-pointer ${
                        isSelected
                          ? 'bg-[#9C2007] text-white shadow-md'
                          : hasEvents
                          ? 'bg-red-50 dark:bg-rose-950/60 text-[#9C2007] dark:text-rose-400 font-black hover:bg-red-100 dark:hover:bg-rose-950'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#152747]'
                      }`}
                    >
                      <span>{day}</span>
                      {hasEvents && !isSelected && (
                        <span className="w-1.5 h-1.5 bg-[#9C2007] dark:bg-rose-400 rounded-full mt-0.5"></span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100 dark:border-blue-900/40 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleFilterDisplayedMonth}
                  className={`text-xs font-black px-3 py-1.5 rounded-xl transition cursor-pointer ${
                    dateFilterMode === 'month' && filterMonth === currentYm
                      ? 'bg-[#9C2007] text-white'
                      : 'bg-slate-100 dark:bg-[#152747] text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-[#1C335C]'
                  }`}
                >
                  Filter This Month
                </button>
                {dateFilterMode !== 'all' && (
                  <button
                    type="button"
                    onClick={handleClearAllFilters}
                    className="text-xs font-black text-[#9C2007] dark:text-rose-400 hover:underline cursor-pointer"
                  >
                    Clear Filter
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Events List Grid */}
          <div className="lg:col-span-2 space-y-6">
            {isLoading && events.length === 0 ? (
              <div className="bg-white dark:bg-[#0E1B33] p-12 rounded-[3.5rem] border border-slate-100 dark:border-blue-900/50 flex items-center justify-center gap-2 text-slate-500 dark:text-slate-400 text-sm font-bold">
                <Loader2 className="w-4 h-4 animate-spin text-[#9C2007]" />
                Loading community events...
              </div>
            ) : visibleEvents.length > 0 ? (
              visibleEvents.map((ev) => (
                <div
                  key={ev.id}
                  onClick={() => setSelectedStory(ev)}
                  className="bg-white dark:bg-[#0E1B33] p-8 rounded-[3.5rem] shadow-xl border border-slate-100 dark:border-blue-900/50 flex flex-col justify-between hover:shadow-2xl hover:-translate-y-1.5 transition-all duration-300 cursor-pointer group"
                >
                  <div>
                    <div className="flex items-center justify-between gap-4 mb-4">
                      <span
                        className={`text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-full ${
                          ev.category === 'sk'
                            ? 'bg-[#000055]/10 dark:bg-blue-950/80 text-[#000055] dark:text-blue-300'
                            : 'bg-[#9C2007]/10 dark:bg-rose-950/80 text-[#9C2007] dark:text-rose-400'
                        }`}
                      >
                        {ev.category === 'sk' ? 'Sangguniang Kabataan' : ev.categoryLabel || 'Barangay Council'}
                      </span>
                      <div className="flex items-center gap-1.5 text-slate-400 dark:text-slate-400 text-xs font-bold">
                        <Calendar className="w-3.5 h-3.5" />
                        <span>{ev.display_date}</span>
                      </div>
                    </div>

                    <h3 className="text-xl font-black text-slate-900 dark:text-white mb-3 group-hover:text-[#9C2007] dark:group-hover:text-rose-400 transition-colors leading-tight">
                      {ev.title}
                    </h3>
                    <p className="text-slate-600 dark:text-slate-300 text-sm leading-relaxed mb-6 font-medium line-clamp-2">
                      {ev.content}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-4 border-t border-slate-50 dark:border-blue-900/40 text-xs">
                    <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 font-semibold">
                      <MapPin className="w-3.5 h-3.5 text-[#9C2007] dark:text-rose-400" />
                      <span>{ev.location}</span>
                    </div>
                    <span className="font-black text-[#9C2007] dark:text-rose-400 uppercase tracking-wider flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                      Read Details &rarr;
                    </span>
                  </div>
                </div>
              ))
            ) : (
              <div className="bg-white dark:bg-[#0E1B33] p-12 rounded-[3.5rem] border border-slate-100 dark:border-blue-900/50 text-center space-y-4">
                <p className="text-slate-500 dark:text-slate-400 font-medium">
                  No events or announcements found for this filter selection.
                </p>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleClearAllFilters}
                    className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-full bg-[#9C2007] text-white text-xs font-black uppercase tracking-wider hover:brightness-110 transition cursor-pointer shadow-md"
                  >
                    <X className="w-3.5 h-3.5" />
                    Clear All Filters
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Event Story Modal */}
        {selectedStory && (
          <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex items-center justify-center p-6 animate-in fade-in">
            <div className="bg-white dark:bg-[#0E1B33] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-blue-900/60 max-w-2xl w-full rounded-[3.5rem] p-8 md:p-12 shadow-2xl relative max-h-[90vh] overflow-y-auto">
              <button
                type="button"
                onClick={() => setSelectedStory(null)}
                className="absolute top-8 right-8 w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center font-black text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                ✕
              </button>

              <span
                className={`text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-full inline-block mb-4 ${
                  selectedStory.category === 'sk'
                    ? 'bg-[#000055]/10 dark:bg-blue-950/80 text-[#000055] dark:text-blue-300'
                    : 'bg-[#9C2007]/10 dark:bg-rose-950/80 text-[#9C2007] dark:text-rose-400'
                }`}
              >
                {selectedStory.category === 'sk'
                  ? 'Sangguniang Kabataan'
                  : selectedStory.categoryLabel || 'Barangay Council'}
              </span>

              <h2 className="text-2xl md:text-3xl font-black text-slate-900 dark:text-white mb-6 leading-tight">
                {selectedStory.title}
              </h2>

              <div className="flex flex-wrap gap-4 text-xs text-slate-500 dark:text-slate-400 font-bold mb-8 pb-6 border-b border-slate-100 dark:border-blue-900/40">
                <div className="flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-[#9C2007] dark:text-rose-400" />
                  <span>{selectedStory.display_date}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-[#9C2007] dark:text-rose-400" />
                  <span>{selectedStory.time}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-[#9C2007] dark:text-rose-400" />
                  <span>{selectedStory.location}</span>
                </div>
              </div>

              <div className="text-slate-700 dark:text-slate-300 leading-relaxed font-medium text-base mb-8 whitespace-pre-line">
                {selectedStory.content}
              </div>

              <button
                type="button"
                onClick={() => setSelectedStory(null)}
                className="w-full bg-[#9C2007] text-white py-4 rounded-full font-black text-xs uppercase tracking-widest hover:brightness-110 transition shadow-lg shadow-[#9C2007]/20 cursor-pointer"
              >
                Close Event
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
