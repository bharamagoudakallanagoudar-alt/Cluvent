/**
 * client/src/components/common/MonthCalendar.jsx
 *
 * Showcase Month-Grid Calendar component (T18c & T18c.1).
 * First & largest showcase section on Student Dashboard (and reusable on Club Lead Dashboard).
 *
 * Features:
 * - Always renders exactly 42 cells (6 rows x 7 cols) to prevent layout jumping.
 * - Clicking a date cell navigates to dedicated day page (/student/calendar/:date?month=YYYY-MM).
 * - Full roving tabindex with Arrow keys + Enter to navigate.
 * - Desktop (lg+): Event pills with category tokens & titles (+N more overflow).
 * - Mobile (<lg): Category-colored dots with +N count.
 * - Density tint for days with >= 3 events.
 * - Registered participant mark (✓) for registered events.
 * - Slim line teaser inside header for nearest upcoming registered event.
 * - Comprehensive 7-category accessible legend.
 * - Animated month title, today pulse, hover lift and press feedback (all CSS-only <= 250ms).
 */

import { useRef, useMemo, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  generateMonthGrid,
  bucketEventsByIstDay,
  formatIstMonthTitle,
  getIstDateKey,
  WEEKDAYS,
} from "../../utils/calendarBucketing.js";
import { getCategoryChipClass, getCategoryTheme, ALL_CATEGORIES } from "../../utils/categories.js";
import {
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  AlertCircle,
  Loader2,
  RefreshCw,
  Info,
  Check,
  Ticket,
} from "lucide-react";

export default function MonthCalendar({
  month,
  year,
  monthNum,
  events = [],
  truncated = false,
  loading = false,
  error = null,
  onRetry,
  onNextMonth,
  onPrevMonth,
  onGoToToday,
  canNext = true,
  canPrev = true,
  slideDirection = "none",
  registeredIds = new Set(),
  nextUpEvent = null,
  onViewTicket = null,
  className = "",
}) {
  const navigate = useNavigate();
  const now = useMemo(() => new Date(), []);
  const todayKey = useMemo(() => getIstDateKey(now), [now]);

  const monthParam = month || `${year}-${String(monthNum).padStart(2, "0")}`;

  // Compute 42-cell grid
  const cells = useMemo(() => {
    return generateMonthGrid(year, monthNum, now);
  }, [year, monthNum, now]);

  // Bucket events by day
  const dayBuckets = useMemo(() => {
    return bucketEventsByIstDay(events);
  }, [events]);

  // Real event counts for this visible month (only counting events falling on current-month days)
  const { totalMonthEvents, userMonthRegistered } = useMemo(() => {
    let total = 0;
    let registered = 0;
    cells.forEach((cell) => {
      if (cell.isCurrentMonth) {
        const evs = dayBuckets[cell.dateStr] || [];
        total += evs.length;
        evs.forEach((ev) => {
          const id = (ev.id || ev._id)?.toString();
          if (id && registeredIds?.has(id)) {
            registered += 1;
          }
        });
      }
    });
    return { totalMonthEvents: total, userMonthRegistered: registered };
  }, [cells, dayBuckets, registeredIds]);

  // Active cell index for roving tabindex (defaults to today if in current month, or 1st day of month)
  const activeCellIndex = useMemo(() => {
    const todayIdx = cells.findIndex((c) => c.isToday && c.isCurrentMonth);
    if (todayIdx !== -1) return todayIdx;

    const firstDayIdx = cells.findIndex((c) => c.isCurrentMonth && c.dayNumber === 1);
    return firstDayIdx !== -1 ? firstDayIdx : 0;
  }, [cells]);

  const cellRefs = useRef([]);

  // Navigate to dedicated day page
  const handleDateClick = useCallback(
    (dateStr) => {
      navigate(`/student/calendar/${dateStr}?month=${monthParam}`);
    },
    [navigate, monthParam]
  );

  // Keyboard navigation on grid cells
  const handleKeyDown = useCallback(
    (e, index) => {
      let targetIndex = null;
      if (e.key === "ArrowLeft") {
        targetIndex = Math.max(0, index - 1);
      } else if (e.key === "ArrowRight") {
        targetIndex = Math.min(41, index + 1);
      } else if (e.key === "ArrowUp") {
        targetIndex = Math.max(0, index - 7);
      } else if (e.key === "ArrowDown") {
        targetIndex = Math.min(41, index + 7);
      } else if (e.key === "Home") {
        targetIndex = cells.findIndex((c) => c.isCurrentMonth && c.dayNumber === 1);
      } else if (e.key === "End") {
        for (let i = 41; i >= 0; i--) {
          if (cells[i].isCurrentMonth) {
            targetIndex = i;
            break;
          }
        }
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        const targetCell = cells[index];
        if (targetCell) {
          handleDateClick(targetCell.dateStr);
        }
        return;
      }

      if (targetIndex !== null && targetIndex !== index) {
        e.preventDefault();
        cellRefs.current[targetIndex]?.focus();
      }
    },
    [cells, handleDateClick]
  );

  const monthTitle = formatIstMonthTitle(year, monthNum);
  const isCurrentMonthActive = todayKey.startsWith(monthParam);

  return (
    <section
      aria-label="Campus Events Calendar"
      className={`calendar-glass-card ${className}`}
    >
      {/* Ambient header glow */}
      <div 
        aria-hidden="true" 
        className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-accent/15 via-accent/5 to-transparent pointer-events-none" 
      />

      {/* Calendar Header */}
      <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-line/70">
        
        {/* Title & Real Count summary */}
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-2xl bg-accent/10 border border-accent/20 text-accent shadow-xs shrink-0 mt-0.5">
            <CalendarIcon className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-widest text-accent">
                Campus Calendar
              </span>
              <span className="text-muted text-xs">•</span>
              <span className="text-xs text-muted font-medium tabular-nums">
                {totalMonthEvents} {totalMonthEvents === 1 ? "event" : "events"}
                {userMonthRegistered > 0 && ` · ${userMonthRegistered} registered by you`}
              </span>
            </div>
            <h2 
              key={monthTitle} 
              className="text-xl sm:text-2xl font-black text-ink tracking-tight animate-in fade-in slide-in-from-bottom-1 duration-200"
            >
              {monthTitle}
            </h2>
          </div>
        </div>

        {/* Header Right: Slim Line Next Up Teaser + Controls */}
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 self-start md:self-auto">
          
          {/* Slim line teaser for nearest registered event */}
          {nextUpEvent && (
            <div className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-accent/10 border border-accent/20 text-xs text-ink shadow-xs">
              <span className="w-2 h-2 rounded-full bg-accent animate-pulse shrink-0" />
              <span className="text-muted font-medium">Next up:</span>
              <span className="font-bold truncate max-w-[140px] md:max-w-[200px]">
                {nextUpEvent.title}
              </span>
              {onViewTicket && (
                <button
                  type="button"
                  onClick={() => onViewTicket(nextUpEvent)}
                  className="inline-flex items-center gap-1 font-bold text-accent hover:underline ml-1"
                >
                  <Ticket className="w-3 h-3" />
                  <span>Ticket</span>
                </button>
              )}
            </div>
          )}

          {/* Controls: Today + Prev/Next buttons */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onGoToToday}
              disabled={isCurrentMonthActive}
              className={`px-3 py-1.5 rounded-xl border border-line text-xs font-bold transition-all focus-visible:outline-2 focus-visible:outline-accent ${
                isCurrentMonthActive
                  ? "bg-line/40 text-muted cursor-not-allowed opacity-60"
                  : "bg-card/90 hover:border-accent/40 hover:bg-card text-ink shadow-xs"
              }`}
            >
              Today
            </button>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onPrevMonth}
                disabled={!canPrev}
                aria-label="Previous month"
                className={`p-1.5 rounded-xl border border-line transition-all focus-visible:outline-2 focus-visible:outline-accent ${
                  !canPrev
                    ? "bg-line/40 text-muted cursor-not-allowed opacity-60"
                    : "bg-card/90 hover:border-accent/40 hover:bg-card text-ink shadow-xs"
                }`}
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onNextMonth}
                disabled={!canNext}
                aria-label="Next month"
                className={`p-1.5 rounded-xl border border-line transition-all focus-visible:outline-2 focus-visible:outline-accent ${
                  !canNext
                    ? "bg-line/40 text-muted cursor-not-allowed opacity-60"
                    : "bg-card/90 hover:border-accent/40 hover:bg-card text-ink shadow-xs"
                }`}
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

      </div>

      {/* Truncated notice banner */}
      {truncated && (
        <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-400 text-xs flex items-center gap-2">
          <Info className="w-4 h-4 shrink-0" />
          <span>Showing the first 100 events scheduled for this month.</span>
        </div>
      )}

      {/* Error state with retry */}
      {error && !loading && (
        <div className="p-6 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-center space-y-2">
          <AlertCircle className="w-6 h-6 text-rose-500 mx-auto" />
          <p className="text-xs font-semibold text-rose-700 dark:text-rose-400">
            {error}
          </p>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-accent text-white text-xs font-semibold hover:opacity-95 shadow transition-all focus-visible:outline-2 focus-visible:outline-accent"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Grid container */}
      <div
        className={`relative z-10 transition-all duration-200 ${
          slideDirection === "left"
            ? "animate-in slide-in-from-right-4 fade-in duration-200"
            : slideDirection === "right"
            ? "animate-in slide-in-from-left-4 fade-in duration-200"
            : ""
        }`}
      >
        {/* Weekday headers (Sunday through Saturday) */}
        <div
          role="row"
          className="grid grid-cols-7 gap-1 text-center text-[11px] font-black text-muted uppercase tracking-wider pb-2"
        >
          {WEEKDAYS.map((day, idx) => (
            <div 
              key={day} 
              role="columnheader"
              className={idx === 0 || idx === 6 ? "text-accent/80 font-black" : ""}
            >
              {day}
            </div>
          ))}
        </div>

        {/* 42-cell Month Grid */}
        <div
          role="grid"
          aria-label={`${monthTitle} Calendar`}
          className="grid grid-cols-7 gap-1 sm:gap-2 relative"
        >
          {loading && (
            <div className="absolute inset-0 z-20 bg-card/70 backdrop-blur-[2px] rounded-2xl flex items-center justify-center">
              <Loader2 className="w-8 h-8 text-accent animate-spin" />
            </div>
          )}

          {cells.map((cell, index) => {
            const isToday = cell.isToday;
            const isCurrentMonth = cell.isCurrentMonth;
            const dayEvents = dayBuckets[cell.dateStr] || [];
            const isWeekend = index % 7 === 0 || index % 7 === 6;

            // Classify registered events
            const registeredCount = dayEvents.filter((ev) => {
              const id = (ev.id || ev._id)?.toString();
              return id && registeredIds?.has(id);
            }).length;

            const hasDensityTint = isCurrentMonth && dayEvents.length >= 3;

            // Accessible screen reader label
            const labelParts = [`${cell.dateStr}`];
            if (isToday) labelParts.push("Today");
            if (dayEvents.length === 0) {
              labelParts.push("no events");
            } else {
              labelParts.push(`${dayEvents.length} events`);
              if (registeredCount > 0) labelParts.push(`${registeredCount} registered`);
            }
            const ariaLabel = labelParts.join(", ");

            // Roving tabindex
            const isFocused = index === activeCellIndex;

            return (
              <button
                key={cell.dateStr}
                ref={(el) => (cellRefs.current[index] = el)}
                type="button"
                role="gridcell"
                tabIndex={isFocused ? 0 : -1}
                aria-label={ariaLabel}
                onClick={() => handleDateClick(cell.dateStr)}
                onKeyDown={(e) => handleKeyDown(e, index)}
                className={`calendar-cell min-h-[64px] sm:min-h-[82px] lg:min-h-[102px] p-1.5 sm:p-2 rounded-2xl flex flex-col justify-between border text-left relative focus-visible:outline-2 focus-visible:outline-accent ${
                  isToday
                    ? "border-accent ring-2 ring-accent/30 bg-card shadow-sm"
                    : hasDensityTint
                    ? "bg-accent/5 dark:bg-accent/10 border-accent/25 hover:border-accent/40"
                    : isCurrentMonth
                    ? isWeekend
                      ? "border-line/70 bg-card/40 hover:border-accent/30 text-ink"
                      : "border-line/80 bg-card/70 hover:border-accent/30 text-ink"
                    : "border-transparent bg-transparent opacity-35 text-muted hover:opacity-60"
                }`}
              >
                {/* Cell Top Row: Day Number + Registered (✓) Badge */}
                <div className="flex items-center justify-between w-full">
                  <span
                    className={`tabular-nums leading-none ${
                      isToday
                        ? "calendar-today-badge px-1.5 py-0.5 rounded-full bg-accent text-white font-black text-[11px] sm:text-xs shadow-xs"
                        : isCurrentMonth
                        ? "text-xs sm:text-sm font-bold text-ink"
                        : "text-xs font-medium text-muted"
                    }`}
                  >
                    {cell.dayNumber}
                  </span>

                  {/* Registered checkmark badge */}
                  {registeredCount > 0 && (
                    <span
                      title="Registered event on this day"
                      className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-accent/20 border border-accent/40 text-accent font-extrabold text-[10px] shadow-2xs"
                    >
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                    </span>
                  )}
                </div>

                {/* Event Markers: Desktop Chips (lg+) vs Mobile Dots (<lg) */}
                <div className="w-full mt-1">
                  
                  {/* Desktop view (lg and above): Rich category-styled title pills */}
                  <div className="hidden lg:flex flex-col gap-1 w-full overflow-hidden">
                    {dayEvents.slice(0, 2).map((ev) => {
                      const id = (ev.id || ev._id)?.toString();
                      const isReg = id && registeredIds?.has(id);
                      return (
                        <div
                          key={id || ev.title}
                          className={`w-full px-1.5 py-0.5 rounded-md text-[10px] font-bold truncate flex items-center gap-1 border shadow-2xs ${getCategoryChipClass(
                            ev.category
                          )}`}
                          title={`${ev.title} (${ev.category || "General"})`}
                        >
                          {isReg && (
                            <span className="w-1.5 h-1.5 rounded-full bg-accent shrink-0 shadow-xs" />
                          )}
                          <span className="truncate">{ev.title}</span>
                        </div>
                      );
                    })}

                    {dayEvents.length > 2 && (
                      <span className="text-[10px] font-extrabold text-muted px-1 truncate leading-tight">
                        +{dayEvents.length - 2} more
                      </span>
                    )}
                  </div>

                  {/* Mobile & Tablet view (< lg): Category dots */}
                  <div className="flex lg:hidden items-center justify-center gap-1 min-h-[10px] flex-wrap">
                    {dayEvents.slice(0, 3).map((ev, i) => {
                      const id = (ev.id || ev._id)?.toString();
                      const isReg = id && registeredIds?.has(id);
                      const catTheme = getCategoryTheme(ev.category);
                      return (
                        <span
                          key={id || `dot-${i}`}
                          style={{ backgroundColor: `var(${catTheme.dotVar})` }}
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                            isReg ? "ring-2 ring-accent ring-offset-1 ring-offset-card shadow-xs" : ""
                          }`}
                          title={`${ev.title} (${catTheme.name})`}
                        />
                      );
                    })}

                    {dayEvents.length > 3 && (
                      <span className="text-[9px] font-black text-muted tabular-nums leading-none">
                        +{dayEvents.length - 2}
                      </span>
                    )}
                  </div>

                </div>
              </button>
            );
          })}
        </div>

        {/* Legend: 7 Category tokens + Registered (✓) */}
        <div className="flex flex-wrap items-center justify-center gap-x-4 sm:gap-x-6 gap-y-2 pt-4 border-t border-line/60 text-[11px] text-muted">
          {ALL_CATEGORIES.map((cat) => {
            const theme = getCategoryTheme(cat);
            return (
              <div key={cat} className="flex items-center gap-1.5">
                <span
                  style={{ backgroundColor: `var(${theme.dotVar})` }}
                  className="w-2.5 h-2.5 rounded-full inline-block shrink-0 shadow-2xs"
                />
                <span className="font-medium text-ink/80">{cat}</span>
              </div>
            );
          })}
          <div className="flex items-center gap-1.5">
            <span className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-accent/20 border border-accent/40 text-accent font-extrabold text-[9px]">
              <Check className="w-2 h-2 stroke-[3]" />
            </span>
            <span className="font-semibold text-accent">Registered</span>
          </div>
        </div>

      </div>
    </section>
  );
}
