import { useState, useEffect } from "react";

export default function IntroOverlay() {
  const [show, setShow] = useState(() => {
    try {
      if (typeof window === "undefined") return false;
      if (
        sessionStorage.getItem("cv-intro") ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
        window.location.search.includes("nointro")
      ) {
        return false;
      }
      return true;
    } catch {
      return false;
    }
  });

  const [isOut, setIsOut] = useState(false);

  useEffect(() => {
    if (!show) return;

    let t2 = null;

    function finish() {
      setIsOut(true);
      try {
        sessionStorage.setItem("cv-intro", "1");
      } catch {
        // ignore
      }
      t2 = setTimeout(() => {
        setShow(false);
      }, 480);
    }

    const t1 = setTimeout(finish, 2200);

    return () => {
      clearTimeout(t1);
      if (t2) clearTimeout(t2);
    };
  }, [show]);

  if (!show) return null;

  return (
    <div
      id="intro"
      role="dialog"
      aria-label="Cluvent introduction"
      className={`fixed inset-0 z-50 flex items-center justify-center transition-opacity duration-500 ${
        isOut ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
      style={{ backgroundColor: "var(--bg)", color: "var(--ink)" }}
    >
      <div className="relative flex flex-col items-center">
        <svg
          viewBox="0 0 200 48"
          className="cv-anim w-72 sm:w-96 h-auto"
          role="img"
          aria-label="cluvent"
          style={{ overflow: "visible", color: "inherit" }}
        >
          <defs>
            <clipPath id="intro-reveal">
              <rect x="50" y="0" width="150" height="48" />
            </clipPath>
          </defs>
          <g transform="translate(24 24)">
            <g className="cv-cg">
              <path
                d="M13.02 -10.93A17 17 0 1 0 13.02 10.93"
                fill="none"
                stroke="currentColor"
                strokeWidth="7"
              />
              <circle
                className="cv-dot"
                cx="14.5"
                cy="0"
                r="3.4"
                fill="var(--cluvent-accent, #2D5BFF)"
              />
            </g>
          </g>
          <g clipPath="url(#intro-reveal)">
            <text
              className="cv-tx"
              x="56"
              y="34"
              fill="currentColor"
              style={{
                font: "500 30px Sora, system-ui, sans-serif",
                letterSpacing: "-0.02em",
              }}
            >
              cluvent
            </text>
          </g>
        </svg>
      </div>
    </div>
  );
}

