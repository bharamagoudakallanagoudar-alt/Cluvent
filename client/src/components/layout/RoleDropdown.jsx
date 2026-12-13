import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown } from "lucide-react";

export default function RoleDropdown({
  label,
  items,
  onSelect,
  triggerClassName = "",
  menuClassName = "",
}) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const itemRefs = useRef([]);
  const menuId = useId();

  useEffect(() => {
    if (!open) return undefined;

    const closeOnOutsidePointer = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };

    document.addEventListener("pointerdown", closeOnOutsidePointer);
    return () => document.removeEventListener("pointerdown", closeOnOutsidePointer);
  }, [open]);

  const focusItem = (index) => {
    const nextIndex = (index + items.length) % items.length;
    setActiveIndex(nextIndex);
    itemRefs.current[nextIndex]?.focus();
  };

  const openAndFocus = (index) => {
    setOpen(true);
    const nextIndex = (index + items.length) % items.length;
    setActiveIndex(nextIndex);
    window.requestAnimationFrame(() => itemRefs.current[nextIndex]?.focus());
  };

  const closeAndRestoreFocus = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  const handleTriggerKeyDown = (event) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      openAndFocus(0);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      openAndFocus(items.length - 1);
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      closeAndRestoreFocus();
    }
  };

  const handleMenuKeyDown = (event) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      focusItem(activeIndex + 1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      focusItem(activeIndex - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      focusItem(0);
    } else if (event.key === "End") {
      event.preventDefault();
      focusItem(items.length - 1);
    } else if (event.key === "Escape") {
      event.preventDefault();
      closeAndRestoreFocus();
    } else if (event.key === "Tab") {
      setOpen(false);
    }
  };

  return (
    <div className="relative" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((wasOpen) => !wasOpen)}
        onKeyDown={handleTriggerKeyDown}
        className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-line px-3 text-xs font-semibold text-ink transition-colors hover:border-accent focus-visible:outline-2 focus-visible:outline-accent ${triggerClassName}`}
      >
        {label}
        <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      </button>

      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label={`${label} options`}
          onKeyDown={handleMenuKeyDown}
          className={`absolute right-0 top-full z-50 mt-2 min-w-44 rounded-xl border border-line bg-card p-1.5 shadow-xl ${menuClassName}`}
        >
          {items.map((item, index) => (
            <Link
              key={item.label}
              ref={(element) => { itemRefs.current[index] = element; }}
              to={item.to}
              role="menuitem"
              tabIndex={activeIndex === index ? 0 : -1}
              onFocus={() => setActiveIndex(index)}
              onClick={() => {
                setOpen(false);
                onSelect?.();
              }}
              className="flex min-h-11 items-center rounded-lg px-3 text-sm text-ink hover:bg-raised focus-visible:bg-raised focus-visible:outline-2 focus-visible:outline-accent"
            >
              {item.label}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
