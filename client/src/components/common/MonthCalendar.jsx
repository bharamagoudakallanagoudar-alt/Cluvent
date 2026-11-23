/**
 * client/src/components/common/MonthCalendar.jsx
 *
 * Core reusable Month-Grid Calendar component.
 * Used on Student Dashboard (T18c) and reusable on Club Lead Dashboard (T19).
 *
 * Features:
 * - Always renders exactly 42 cells (6 rows x 7 cols) to prevent layout jumping.
 * - Roving tabindex with fallback (selected date -> today -> 1st of month).
 * - Markers differentiated by shape & colour:
 *     Registered: filled dot (●) in accent colour
 *     Campus: hollow ring (○) in high-contrast neutral
 * - Full accessible legend and informative ARIA labels.
 * - CSS-only directional month slide and selected-date feedback.
 * - Grid on top, day agenda below inside the same card.
 * - Loading skeleton and error with Retry button.
 */

import { useState, useRef, useEffect, useMemo, useCallback } from "react";
import {
  generateMonthGrid,
  bucketEventsByIstDay,
  formatIstMonthTitle,
  getIstDateKey,
  WEEKDAYS,
} from "../../utils/calendarBucketing.js";
import DayAgendaPanel from "./DayAgendaPanel.jsx";
import {
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  AlertCircle,
  Loader2,
  RefreshCw,
  Info,
} from "lucide-react";

export default function MonthCalendar({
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
  onViewDetails,
  onViewTicket,
  renderDayPanel,
  className = "",
}) {
  const now = useMemo(() => new Date(), []);
  const todayKey = useMemo(() => getIstDateKey(now), [now]);

  // Selected date inside the calendar: defaults to today if in current month, or 1st of month
  const [selectedDate, setSelectedDate] = useState(() => {
    const { year: curY, month: curM } = { year, month: monthNum };
    const monthPrefix = `${curY}-${String(curM).padStart(2, "0")}`;
    if (todayKey.startsWith(monthPrefix)) {
      return todayKey;
    }
    return `${monthPrefix}-01`;
  });

  // Keep selected date aligned when month changes
  useEffect(() => {
    const monthPrefix = `${year}-${String(monthNum).padStart(2, "0")}`;
    setSelectedDate((prev) => {
      if (prev && prev.startsWith(monthPrefix)) return prev;
      if (todayKey.startsWith(monthPrefix)) return todayKey;
      return `${monthPrefix}-01`;
    });
  }, [year, monthNum, todayKey]);

  // Compute 42-cell grid
  const cells = useMemo(() => {
    return generateMonthGrid(year, monthNum, now);
  }, [year, monthNum, now]);

  // Bucket events by day
  const dayBuckets = useMemo(() => {
    return bucketEventsByIstDay(events);
  }, [events]);

  // Rule 8: Roving tabindex fallback
  // If selectedDate is in visible month -> that cell has tabIndex 0
  // Else if today is in visible month -> today has tabIndex 0
  // Else -> 1st day of the month has tabIndex 0
  const activeCellIndex = useMemo(() => {
    const selectedIdx = cells.findIndex((c) => c.dateStr === selectedDate && c.isCurrentMonth);
    if (selectedIdx !== -1) return selectedIdx;

    const todayIdx = cells.findIndex((c) => c.isToday && c.isCurrentMonth);
    if (todayIdx !== -1) return todayIdx;

    const firstDayIdx = cells.findIndex((c) => c.isCurrentMonth && c.dayNumber === 1);
    return firstDayIdx !== -1 ? firstDayIdx : 0;
  }, [cells, selectedDate]);

  const cellRefs = useRef([]);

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
        // Last day of current month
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
          setSelectedDate(targetCell.dateStr);
        }
        return;
      }

      if (targetIndex !== null && targetIndex !== index) {
        e.preventDefault();
        cellRefs.current[targetIndex]?.focus();
        const targetCell = cells[targetIndex];
        if (targetCell) {
          setSelectedDate(targetCell.dateStr);
        }
      }
    },
    [cells]
  );

  const monthTitle = formatIstMonthTitle(year, monthNum);
  const isCurrentMonthActive = todayKey.startsWith(`${year}-${String(monthNum).padStart(2, "0")}`);

  // Selected day events
  const selectedDayEvents = dayBuckets[selectedDate] || [];

  return (
    <div
      className={`glass-panel rounded-3xl p-5 sm:p-7 border border-line shadow-lg bg-card/60 space-y-6 ${className}`}
    >
      {/* Calendar Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-line">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-accent/10 border border-accent/20 text-accent">
            <CalendarIcon className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-accent block">
              Campus Calendar
            </span>
            <h2 className="text-lg sm:text-xl font-black text-ink leading-tight">
              {monthTitle}
            </h2>
          </div>
        </div>

        {/* Controls: Today + Prev/Next buttons */}
        <div className="flex items-center gap-2 self-end sm:self-auto">
          <button
            type="button"
            onClick={onGoToToday}
            disabled={isCurrentMonthActive}
            className={`px-3 py-1.5 rounded-xl border border-line text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
              isCurrentMonthActive
                ? "bg-line/40 text-muted cursor-not-allowed"
                : "bg-card hover:border-accent/40 text-ink"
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
              className={`p-1.5 rounded-xl border border-line transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
                !canPrev
                  ? "bg-line/40 text-muted cursor-not-allowed"
                  : "bg-card hover:border-accent/40 text-ink"
              }`}
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onNextMonth}
              disabled={!canNext}
              aria-label="Next month"
              className={`p-1.5 rounded-xl border border-line transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
                !canNext
                  ? "bg-line/40 text-muted cursor-not-allowed"
                  : "bg-card hover:border-accent/40 text-ink"
              }`}
            >
              <ChevronRight className="w-4 h-4" />
            </button>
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
        className={`transition-all duration-200 ${
          slideDirection === "left"
            ? "animate-in slide-in-from-right-4 fade-in duration-200"
            : slideDirection === "right"
            ? "animate-in slide-in-from-left-4 fade-in duration-200"
            : ""
        }`}
      >
        {/* Weekday headers */}
        <div
          role="row"
          className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-muted uppercase tracking-wider pb-2"
        >
          {WEEKDAYS.map((day) => (
            <div key={day} role="columnheader">
              {day}
            </div>
          ))}
        </div>

        {/* 42-cell Month Grid */}
        <div
          role="grid"
          aria-label={`${monthTitle} Calendar`}
          className="grid grid-cols-7 gap-1 sm:gap-1.5 relative"
        >
          {loading && (
            <div className="absolute inset-0 z-20 bg-card/60 backdrop-blur-[1px] rounded-2xl flex items-center justify-center">
              <Loader2 className="w-7 h-7 text-accent animate-spin" />
            </div>
          )}

          {cells.map((cell, index) => {
            const isSelected = cell.dateStr === selectedDate;
            const isToday = cell.isToday;
            const isCurrentMonth = cell.isCurrentMonth;
            const dayEvents = dayBuckets[cell.dateStr] || [];

            // Classify events: registered vs campus
            const registeredCount = dayEvents.filter((ev) => {
              const id = (ev.id || ev._id)?.toString();
              return id && registeredIds?.has(id);
            }).length;
            const campusCount = dayEvents.length - registeredCount;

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

            // Roving tabindex: cell at activeCellIndex gets 0, all others -1
            const isFocused = index === activeCellIndex;

            return (
              <button
                key={cell.dateStr}
                ref={(el) => (cellRefs.current[index] = el)}
                type="button"
                role="gridcell"
                tabIndex={isFocused ? 0 : -1}
                aria-selected={isSelected}
                aria-label={ariaLabel}
                onClick={() => setSelectedDate(cell.dateStr)}
                onKeyDown={(e) => handleKeyDown(e, index)}
                className={`min-h-[52px] sm:min-h-[64px] p-1.5 sm:p-2 rounded-2xl flex flex-col items-center justify-between border transition-all text-left relative focus-visible:outline-2 focus-visible:outline-accent ${
                  isSelected
                    ? "bg-accent/15 border-accent text-accent shadow-sm scale-[0.98]"
                    : isToday
                    ? "border-accent/40 bg-card hover:border-accent text-ink"
                    : isCurrentMonth
                    ? "border-line bg-card/60 hover:border-accent/30 text-ink"
                    : "border-transparent bg-transparent opacity-40 text-muted hover:opacity-70"
                }`}
              >
                {/* Day number */}
                <span
                  className={`text-xs sm:text-sm font-semibold tabular-nums leading-none ${
                    isToday
                      ? "px-1.5 py-0.5 rounded-full bg-accent text-white font-extrabold text-[11px] sm:text-xs"
                      : isSelected
                      ? "font-bold text-accent"
                      : ""
                  }`}
                >
                  {cell.dayNumber}
                </span>

                {/* Markers: Up to 3 indicators (dots/rings) + optional +N count */}
                <div className="flex items-center justify-center gap-1 mt-1 min-h-[6px]">
                  {dayEvents.length <= 3 ? (
                    <>
                      {/* Registered events: filled dots */}
                      {Array.from({ length: registeredCount }).map((_, i) => (
                        <span
                          key={`reg-${i}`}
                          className="w-1.5 h-1.5 rounded-full bg-accent shrink-0 shadow-xs"
                          title="Registered event"
                        />
                      ))}
                      {/* Campus events: hollow rings */}
                      {Array.from({ length: campusCount }).map((_, i) => (
                        <span
                          key={`cam-${i}`}
                          className="w-1.5 h-1.5 rounded-full border-2 border-muted-foreground/70 dark:border-muted/90 bg-transparent shrink-0"
                          title="Campus event"
                        />
                      ))}
                    </>
                  ) : (
                    <>
                      {/* If > 3 events, show up to 2 markers and a +N count badge */}
                      {registeredCount > 0 ? (
                        <span className="w-1.5 h-1.5 rounded-full bg-accent shrink-0 shadow-xs" />
                      ) : (
                        <span className="w-1.5 h-1.5 rounded-full border-2 border-muted-foreground/70 dark:border-muted/90 bg-transparent shrink-0" />
                      )}
                      <span className="text-[9px] font-extrabold text-muted tabular-nums leading-none">
                        +{dayEvents.length - 1}
                      </span>
                    </>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Legend */}
        <div className="flex items-center justify-center gap-4 sm:gap-6 pt-3 text-[11px] text-muted">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-accent inline-block shrink-0" />
            <span>My events (registered)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full border-2 border-muted-foreground/70 dark:border-muted/90 bg-transparent inline-block shrink-0" />
            <span>Campus events</span>
          </div>
        </div>
      </div>

      {/* Day Agenda Panel rendered below the grid in the same card (Rule 10) */}
      {renderDayPanel ? (
        renderDayPanel({
          selectedDate,
          events: selectedDayEvents,
          registeredIds,
          onViewDetails,
          onViewTicket,
        })
      ) : (
        <DayAgendaPanel
          selectedDate={selectedDate}
          events={selectedDayEvents}
          registeredIds={registeredIds}
          onViewDetails={onViewDetails}
          onViewTicket={onViewTicket}
        />
      )}
    </div>
  );
}
