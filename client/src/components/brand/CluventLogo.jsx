// Usage: <CluventLogo height={28} />   <CluventLogo variant="symbol" height={32} />
// Color follows CSS: set `color` for the ink and --cluvent-accent for the dot.
import { useId } from "react";

const ARC = "M13.02 -10.93A17 17 0 1 0 13.02 10.93";

export default function CluventLogo({
  variant = "full",
  height = 28,
  animate = false,
  className = "",
  ...rest
}) {
  const id = useId();
  const full = variant === "full";
  return (
    <svg
      viewBox={full ? "0 0 200 48" : "0 0 48 48"}
      height={height}
      className={`cv-logo ${animate ? "cv-anim" : ""} ${className}`}
      role="img"
      aria-label={full ? "cluvent" : "Cluvent"}
      style={{ overflow: "visible", color: "inherit" }}
      {...rest}
    >
      {full && (
        <defs>
          <clipPath id={id}>
            <rect x="50" y="0" width="150" height="48" />
          </clipPath>
        </defs>
      )}
      <g transform="translate(24 24)">
        <g className="cv-cg">
          <path d={ARC} fill="none" stroke="currentColor" strokeWidth="7" />
          <circle
            className="cv-dot"
            cx="14.5"
            cy="0"
            r="3.4"
            fill="var(--cluvent-accent, #2D5BFF)"
          />
        </g>
      </g>
      {full && (
        <g clipPath={`url(#${id})`}>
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
      )}
    </svg>
  );
}

