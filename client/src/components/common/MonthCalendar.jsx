/**
 * client/src/components/common/MonthCalendar.jsx
 *
 * Redesigned Showcase Month-Grid Calendar (T18c.2).
 * Features:
 * - Glassmorphism surface with ambient aurora drift layers.
 * - Direction-aware month change animation + replay animation trigger.
 * - Unique event counts ("N events this month · M registered by you").
 * - Solid category chips with white text (1 event: 2-line title+time; 2 events: two 1-line chips; 3+ events: 1 chip + "+N more").
 * - Today ripple pulse ring in IST.
 * - Out-of-month dashed/faded tiles with real padding-day event integration.
 * - Hover / keyboard focus details popover.
 * - "Coming up" panel (beside grid on desktop, below on mobile) with relative time pill (TODAY/TOMORROW/IN N DAYS).
 * - Full 7-category accessible legend.
 */

import { useState, useRef, useMemo, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  generateMonthGrid,
  bucketEventsByIstDay,
  formatIstMonthTitle,
  getIstDateKey,
  countUniqueEventsInMonth,
  countUniqueRegisteredInMonth,
  formatIstTime,
  formatIstChipTime,
  getIstRelativeDayLabel,
  WEEKDAYS,
} from "../../utils/calendarBucketing.js";
import {
  getCategoryTheme,
  getCategorySolidClass,
  resolveCategoryDotVar,
  ALL_CATEGORIES,
} from "../../utils/categories.js";
import {
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  RotateCcw,
  Check,
  Clock,
  MapPin,
  AlertCircle,
  Loader2,
  RefreshCw,
  Info,
  Sparkles,
} from "lucide-react";

export default function MonthCalendar({
  month,
  year,
  monthNum,
  events = [],
  allVisibleEvents = [],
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
  animKey = 0,
  onReplayAnimation,
  className = "",
}) {
  const navigate = useNavigate();
  const now = useMemo(() => new Date(), []);
  const todayKey = useMemo(() => getIstDateKey(now), [now]);
  const monthParam = month || `${year}-${String(monthNum).padStart(2, "0")}`;

  // Popover state for hover / keyboard focus
  const [activePopover, setActivePopover] = useState(null); // { dateStr, events, x, y }
  const popoverTimeoutRef = useRef(null);

  // Compute 42-cell grid
  const cells = useMemo(() => {
    return generateMonthGrid(year, monthNum, now);
  }, [year, monthNum, now]);

  // Combine events for padding day coverage
  const eventsForBucketing = useMemo(() => {
    return allVisibleEvents.length > 0 ? allVisibleEvents : events;
  }, [allVisibleEvents, events]);

  // Bucket events by IST day
  const dayBuckets = useMemo(() => {
    return bucketEventsByIstDay(eventsForBucketing);
  }, [eventsForBucketing]);

  // Unique event counts in current month (deduplicated across month & padding days)
  const uniqueTotal = useMemo(() => {
    return countUniqueEventsInMonth(eventsForBucketing, year, monthNum);
  }, [eventsForBucketing, year, monthNum]);

  const uniqueRegistered = useMemo(() => {
    return countUniqueRegisteredInMonth(eventsForBucketing, year, monthNum, registeredIds);
  }, [eventsForBucketing, year, monthNum, registeredIds]);

  // Active cell index for roving tabindex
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

  // Popover handlers
  const handleCellMouseEnter = (e, cell, dayEvents) => {
    if (dayEvents.length === 0) {
      setActivePopover(null);
      return;
    }
    if (popoverTimeoutRef.current) clearTimeout(popoverTimeoutRef.current);

    const rect = e.currentTarget.getBoundingClientRect();
    setActivePopover({
      dateStr: cell.dateStr,
      dayNumber: cell.dayNumber,
      events: dayEvents,
      top: rect.top + window.scrollY,
      left: rect.left + rect.width / 2,
    });
  };

  const handleCellMouseLeave = () => {
    popoverTimeoutRef.current = setTimeout(() => {
      setActivePopover(null);
    }, 200);
  };

  const handleCellFocus = (e, cell, dayEvents) => {
    handleCellMouseEnter(e, cell, dayEvents);
  };

  const handleCellBlur = () => {
    setActivePopover(null);
  };

  // "Coming Up" Rail: upcoming events from current + prefetched months (max 5)
  const comingUpEvents = useMemo(() => {
    const list = eventsForBucketing.filter((ev) => {
      const end = ev.endTime ? new Date(ev.endTime) : new Date(ev.startTime);
      return end.getTime() >= now.getTime();
    });

    list.sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
    return list.slice(0, 5);
  }, [eventsForBucketing, now]);

  const monthTitle = formatIstMonthTitle(year, monthNum);
  const isCurrentMonthActive = todayKey.startsWith(monthParam);

  return (
    <section
      data-testid="section-calendar"
      aria-label="Campus Events Calendar"
      className={`calendar-glass-card rounded-3xl p-6 sm:p-8 lg:p-9 relative overflow-hidden transition-all duration-300 ${className}`}
    >
      {/* Aurora Ambient Drift Blooms (behind glass cards) */}
      <div
        aria-hidden="true"
        className="aurora-blob aurora-drift-slow -top-24 -left-20 w-80 h-80 rounded-full bg-[var(--aurora-blue)] blur-3xl pointer-events-none absolute z-0"
      />
      <div
        aria-hidden="true"
        className="aurora-blob aurora-drift-slow top-10 right-0 w-80 h-80 rounded-full bg-[var(--aurora-violet)] blur-3xl pointer-events-none absolute z-0"
      />
      <div
        aria-hidden="true"
        className="aurora-blob aurora-drift-slow -bottom-20 left-1/3 w-72 h-72 rounded-full bg-[var(--aurora-teal)] blur-3xl pointer-events-none absolute z-0"
      />

      {/* Calendar Header with Aurora Glow Bar */}
      <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-5 pb-6 border-b border-line/80">
        
        {/* Title & Unique Counts Summary */}
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-2xl bg-accent/15 border border-accent/25 text-accent shadow-xs shrink-0 mt-0.5">
            <CalendarIcon className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-black uppercase tracking-widest text-accent">
                Campus Calendar
              </span>
              <span className="text-muted text-xs">•</span>
              <span className="text-xs text-muted font-semibold tabular-nums">
                {uniqueTotal} {uniqueTotal === 1 ? "event" : "events"} this month
                {uniqueRegistered > 0 && ` · ${uniqueRegistered} registered by you`}
              </span>
            </div>
            <h2
              key={`${monthTitle}-${animKey}`}
              className="text-2xl sm:text-3xl font-black text-ink tracking-tight animate-in fade-in duration-200"
            >
              {monthTitle}
            </h2>
          </div>
        </div>

        {/* Controls: Replay Animation + Today + Prev/Next Buttons */}
        <div className="flex items-center gap-2 self-start md:self-auto">
          {/* Replay Animation Button */}
          {onReplayAnimation && (
            <button
              type="button"
              onClick={onReplayAnimation}
              title="Replay calendar entrance animation"
              aria-label="Replay animation"
              className="p-2 rounded-xl border border-line bg-card/70 hover:border-accent/40 hover:bg-card text-muted hover:text-ink transition-all focus-visible:outline-2 focus-visible:outline-accent shadow-xs"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}

          {/* Today Button */}
          <button
            type="button"
            onClick={onGoToToday}
            disabled={isCurrentMonthActive}
            className={`px-3 py-1.5 rounded-xl border border-line text-xs font-bold transition-all focus-visible:outline-2 focus-visible:outline-accent ${
              isCurrentMonthActive
                ? "bg-line/40 text-muted cursor-not-allowed opacity-50"
                : "bg-card/90 hover:border-accent/40 hover:bg-card text-ink shadow-xs"
            }`}
          >
            Today
          </button>

          {/* Month Navigation Prev / Next */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onPrevMonth}
              disabled={!canPrev}
              aria-label="Previous month"
              className={`p-1.5 rounded-xl border border-line transition-all focus-visible:outline-2 focus-visible:outline-accent ${
                !canPrev
                  ? "bg-line/40 text-muted cursor-not-allowed opacity-50"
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
                  ? "bg-line/40 text-muted cursor-not-allowed opacity-50"
                  : "bg-card/90 hover:border-accent/40 hover:bg-card text-ink shadow-xs"
              }`}
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Truncated Notice Banner */}
      {truncated && (
        <div className="mt-3 p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-400 text-xs flex items-center gap-2">
          <Info className="w-4 h-4 shrink-0" />
          <span>Displaying the first 100 scheduled events for this month.</span>
        </div>
      )}

      {/* Error state with retry */}
      {error && !loading && (
        <div className="mt-4 p-6 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-center space-y-2">
          <AlertCircle className="w-6 h-6 text-rose-500 mx-auto" />
          <p className="text-xs font-semibold text-rose-700 dark:text-rose-400">{error}</p>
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

      {/* Main Responsive Layout: Desktop Grid (8 cols) + Coming Up (4 cols) */}
      <div className="relative z-10 mt-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* Month Grid Column (Desktop 8 cols, Mobile full width) */}
        <div className="lg:col-span-8">
          
          {/* Weekday Row */}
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

          {/* 42-Cell Grid with Direction-Aware Animation */}
          <div
            key={`${monthParam}-${animKey}`}
            role="grid"
            aria-label={`${monthTitle} Calendar`}
            className={`grid grid-cols-7 gap-1 sm:gap-2 relative ${
              slideDirection === "left"
                ? "calendar-slide-left"
                : slideDirection === "right"
                ? "calendar-slide-right"
                : ""
            }`}
          >
            {loading && (
              <div className="absolute inset-0 z-20 bg-card/75 backdrop-blur-[2px] rounded-2xl flex items-center justify-center">
                <Loader2 className="w-8 h-8 text-accent animate-spin" />
              </div>
            )}

            {cells.map((cell, index) => {
              const isToday = cell.isToday;
              const isCurrentMonth = cell.isCurrentMonth;
              const dayEvents = dayBuckets[cell.dateStr] || [];
              const isWeekend = index % 7 === 0 || index % 7 === 6;

              const registeredCount = dayEvents.filter((ev) => {
                const id = (ev.id || ev._id)?.toString();
                return id && registeredIds?.has(id);
              }).length;

              const hasDensityTint = isCurrentMonth && dayEvents.length >= 3;
              const hasEvents = dayEvents.length > 0;
              const isFocused = index === activeCellIndex;

              const labelParts = [`${cell.dateStr}`];
              if (isToday) labelParts.push("Today");
              if (dayEvents.length === 0) {
                labelParts.push("no events");
              } else {
                labelParts.push(`${dayEvents.length} events`);
                if (registeredCount > 0) labelParts.push(`${registeredCount} registered`);
              }
              const ariaLabel = labelParts.join(", ");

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
                  onMouseEnter={(e) => handleCellMouseEnter(e, cell, dayEvents)}
                  onMouseLeave={handleCellMouseLeave}
                  onFocus={(e) => handleCellFocus(e, cell, dayEvents)}
                  onBlur={handleCellBlur}
                  style={{ "--cell-idx": index }}
                  className={`calendar-cell calendar-cell-wave min-h-[68px] sm:min-h-[86px] lg:min-h-[102px] p-1.5 sm:p-2 rounded-2xl flex flex-col justify-between border text-left relative focus-visible:outline-2 focus-visible:outline-accent ${
                    isToday
                      ? "border-accent ring-2 ring-accent/30 bg-card/90 shadow-sm"
                      : hasDensityTint
                      ? "border-accent/30 bg-accent/10 dark:bg-accent/15 hover:border-accent/40"
                      : isCurrentMonth
                      ? hasEvents
                        ? "border-line/90 bg-white/95 dark:bg-card/85 hover:border-accent/40 text-ink shadow-xs"
                        : isWeekend
                        ? "border-line/60 bg-white/70 dark:bg-card/40 hover:border-accent/30 text-ink"
                        : "border-line/75 bg-white/80 dark:bg-card/60 hover:border-accent/30 text-ink"
                      : hasEvents
                      ? "border-dashed border-accent/40 bg-line/25 dark:bg-white/[0.04] opacity-80 text-muted hover:opacity-100 hover:border-accent"
                      : "border-dashed border-line/50 bg-line/15 dark:bg-transparent opacity-40 text-muted hover:opacity-70"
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

                    {registeredCount > 0 && (
                      <span
                        title="Registered event on this day"
                        className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-accent text-white font-black text-[9px] shadow-xs"
                      >
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      </span>
                    )}
                  </div>

                  {/* Event Chips / Dots */}
                  <div className="w-full mt-1">
                    
                    {/* Desktop View (>= lg): Solid Color Chips */}
                    <div className="hidden lg:flex flex-col gap-1 w-full overflow-hidden">
                      {dayEvents.length === 1 && (
                        /* 1 Event: 2-line solid chip (Title + IST time range) */
                        <div
                          className={`w-full px-1.5 py-1 rounded-md shadow-xs border border-white/10 ${getCategorySolidClass(
                            dayEvents[0].category
                          )}`}
                          title={`${dayEvents[0].title} (${formatIstChipTime(dayEvents[0].startTime, dayEvents[0].endTime)})`}
                        >
                          <div className="text-[10px] font-bold truncate leading-tight">
                            {dayEvents[0].title}
                          </div>
                          <div className="text-[9px] font-semibold opacity-95 truncate leading-tight mt-0.5">
                            {formatIstChipTime(dayEvents[0].startTime, dayEvents[0].endTime)}
                          </div>
                        </div>
                      )}

                      {dayEvents.length === 2 && (
                        /* 2 Events: two 1-line chips */
                        dayEvents.map((ev) => (
                          <div
                            key={ev.id || ev._id || ev.title}
                            className={`w-full px-1.5 py-0.5 rounded-md text-[10px] font-bold truncate shadow-xs border border-white/10 ${getCategorySolidClass(
                              ev.category
                            )}`}
                            title={`${ev.title} (${formatIstChipTime(ev.startTime, ev.endTime)})`}
                          >
                            <span className="truncate">{ev.title}</span>
                          </div>
                        ))
                      )}

                      {dayEvents.length >= 3 && (
                        /* 3+ Events: 1 solid chip + "+N more" */
                        <>
                          <div
                            className={`w-full px-1.5 py-0.5 rounded-md text-[10px] font-bold truncate shadow-xs border border-white/10 ${getCategorySolidClass(
                              dayEvents[0].category
                            )}`}
                            title={`${dayEvents[0].title} (${formatIstChipTime(dayEvents[0].startTime, dayEvents[0].endTime)})`}
                          >
                            <span className="truncate">{dayEvents[0].title}</span>
                          </div>
                          <span className="text-[10px] font-black text-muted px-1 truncate leading-tight">
                            +{dayEvents.length - 1} more
                          </span>
                        </>
                      )}
                    </div>

                    {/* Mobile & Tablet (< lg): Category Dots */}
                    <div className="flex lg:hidden items-center justify-center gap-1 min-h-[10px] flex-wrap">
                      {dayEvents.slice(0, 3).map((ev, i) => {
                        const id = (ev.id || ev._id)?.toString();
                        const isReg = id && registeredIds?.has(id);
                        const catTheme = getCategoryTheme(ev.category);
                        const dotBg = resolveCategoryDotVar(catTheme);
                        return (
                          <span
                            key={id || `dot-${i}`}
                            style={{ backgroundColor: dotBg }}
                            className={`w-1.5 h-1.5 rounded-full shrink-0 shadow-xs ${
                              isReg ? "ring-2 ring-accent ring-offset-1 ring-offset-card" : ""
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

          {/* Legend: 7 Solid Categories + Registered Mark */}
          <div className="flex flex-wrap items-center justify-center gap-x-4 sm:gap-x-6 gap-y-2 pt-4 border-t border-line/60 text-[11px] text-muted mt-4">
            {ALL_CATEGORIES.map((cat) => {
              const theme = getCategoryTheme(cat);
              const dotBg = resolveCategoryDotVar(theme);
              return (
                <div key={cat} className="flex items-center gap-1.5">
                  <span
                    style={{ backgroundColor: dotBg }}
                    className="w-3 h-3 rounded-full inline-block shrink-0 shadow-xs ring-1 ring-black/10 dark:ring-white/20"
                  />
                  <span className="font-semibold text-ink/90">{cat}</span>
                </div>
              );
            })}
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-accent text-white font-black text-[9px] shadow-xs">
                <Check className="w-2 h-2 stroke-[3]" />
              </span>
              <span className="font-bold text-accent">Registered</span>
            </div>
          </div>

        </div>

        {/* Coming Up Side Rail (Desktop 4 cols, Mobile stacked below) */}
        <div className="lg:col-span-4 space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-line/60">
            <h3 className="text-sm font-black text-ink uppercase tracking-wider flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-accent" />
              <span>Coming Up</span>
            </h3>
            <span className="text-xs text-muted font-bold tabular-nums">
              {comingUpEvents.length} upcoming
            </span>
          </div>

          {comingUpEvents.length === 0 ? (
            <div className="p-6 rounded-2xl border border-dashed border-line text-center space-y-2 bg-card/40">
              <p className="text-xs text-muted font-medium">
                No upcoming events in this period. Browse next month or explore club fests!
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {comingUpEvents.map((ev) => {
                const id = (ev.id || ev._id)?.toString();
                const isReg = id && registeredIds?.has(id);
                const evDateKey = getIstDateKey(ev.startTime);
                const relLabel = getIstRelativeDayLabel(evDateKey, now);
                const [y, m, d] = evDateKey.split("-").map(Number);
                const dObj = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
                const monthShort = new Intl.DateTimeFormat("en-IN", {
                  timeZone: "Asia/Kolkata",
                  month: "short",
                }).format(dObj).toUpperCase();

                return (
                  <div
                    key={id || ev.title}
                    onClick={() => handleDateClick(evDateKey)}
                    className="group p-3.5 rounded-2xl border border-line bg-card/70 hover:border-accent/40 hover:bg-card transition-all cursor-pointer shadow-xs flex items-start gap-3"
                  >
                    {/* Date Badge */}
                    <div className="flex flex-col items-center justify-center w-12 h-12 rounded-xl bg-accent/10 border border-accent/20 shrink-0 text-center font-black">
                      <span className="text-sm text-accent leading-none">{d}</span>
                      <span className="text-[9px] text-muted tracking-widest mt-0.5">{monthShort}</span>
                    </div>

                    {/* Event Info */}
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {/* Relative day pill */}
                        <span
                          className={`text-[9px] font-black px-2 py-0.5 rounded-full ${
                            relLabel === "TODAY"
                              ? "bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30"
                              : relLabel === "TOMORROW"
                              ? "bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30"
                              : "bg-line/60 text-muted border border-line"
                          }`}
                        >
                          {relLabel}
                        </span>

                        {isReg && (
                          <span className="text-[9px] font-black px-2 py-0.5 rounded-full bg-accent/15 text-accent border border-accent/30 flex items-center gap-0.5">
                            <Check className="w-2.5 h-2.5 stroke-[3]" />
                            <span>Registered</span>
                          </span>
                        )}
                      </div>

                      <h4 className="text-xs font-bold text-ink truncate group-hover:text-accent transition-colors">
                        {ev.title}
                      </h4>

                      <div className="flex items-center gap-2 text-[11px] text-muted">
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          <span>{formatIstTime(ev.startTime)}</span>
                        </span>
                        <span>•</span>
                        <span className="truncate flex items-center gap-1">
                          <MapPin className="w-3 h-3 shrink-0" />
                          <span className="truncate">{ev.venueName || "BMSCE"}</span>
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

      </div>

      {/* Floating Hover/Focus Popover */}
      {activePopover && (
        <div
          role="tooltip"
          aria-hidden="true"
          className="calendar-popover-glass fixed z-50 p-4 rounded-2xl w-72 text-left pointer-events-none transform -translate-x-1/2 -translate-y-full -mt-2 animate-in fade-in zoom-in-95 duration-150 select-none"
          style={{ top: activePopover.top, left: activePopover.left }}
        >
          <div className="flex items-center justify-between pb-2 border-b border-line/60">
            <span className="text-xs font-black text-ink">
              {activePopover.dateStr}
            </span>
            <span className="text-[10px] font-bold text-accent">
              {activePopover.events.length} {activePopover.events.length === 1 ? "event" : "events"}
            </span>
          </div>

          <div className="mt-2.5 space-y-2.5 max-h-56 overflow-y-auto">
            {activePopover.events.map((ev) => {
              const id = (ev.id || ev._id)?.toString();
              const isReg = id && registeredIds?.has(id);
              return (
                <div key={id || ev.title} className="space-y-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold text-ink leading-tight truncate">
                      {ev.title}
                    </span>
                    <span
                      className={`text-[9px] font-bold px-1.5 py-0.2 rounded ${getCategorySolidClass(
                        ev.category
                      )}`}
                    >
                      {ev.category || "General"}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 text-[10px] text-muted">
                    <Clock className="w-3 h-3 text-accent shrink-0" />
                    <span className="font-semibold text-ink/90">{formatIstChipTime(ev.startTime, ev.endTime)}</span>
                    <span>•</span>
                    <span className="truncate">{ev.venueName || "Campus"}</span>
                  </div>

                  {isReg && (
                    <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                      <span>Registered as Participant</span>
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          <div className="mt-3 pt-2 border-t border-line/60 text-center">
            <span className="text-[10px] font-bold text-accent">
              Click to view full day agenda →
            </span>
          </div>
        </div>
      )}

    </section>
  );
}
