/**
 * client/src/components/student/CertificatesSection.jsx
 *
 * Section 7: Certificates.
 * Displays issued certificates from GET /api/me/certificates.
 * Rules:
 * - Links to "/#verify" or copyable verification ID (since dedicated /verify/:id client route is not mounted)
 * - Completely hidden if student has 0 certificates.
 */

import { Award, ExternalLink, Calendar } from "lucide-react";
import { formatEventSchedule } from "../../utils/dateFormatter.js";

export default function CertificatesSection({ certificates = [] }) {
  if (!certificates || certificates.length === 0) {
    return null; // Per specification: hide if count === 0
  }

  return (
    <div className="cv-card rounded-3xl p-6 sm:p-7 space-y-4">
      <div className="flex items-center justify-between pb-2 border-b border-line">
        <div className="flex items-center gap-2">
          <Award className="w-4 h-4" style={{ color: "var(--tint-violet)" }} />
          <h2 className="text-base font-extrabold text-ink">Certificates</h2>
        </div>
        <span className="text-xs text-muted font-bold tabular-nums">
          {certificates.length} Issued
        </span>
      </div>

      <div className="space-y-3">
        {certificates.map((cert) => {
          const schedule = formatEventSchedule({ startTime: cert.issuedAt });

          return (
            <div
              key={cert._id || cert.verificationId}
              className="p-4 rounded-2xl cv-card cv-card-interactive space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-accent">
                  {cert.clubName || "BMSCE Club"}
                </span>
                <span className="text-[10px] font-bold text-muted tabular-nums flex items-center gap-1">
                  <Calendar className="w-3 h-3 text-muted" />
                  <span>{schedule.primary}</span>
                </span>
              </div>

              <h3 className="text-sm font-bold text-ink leading-tight line-clamp-1" title={cert.eventTitle}>
                {cert.eventTitle}
              </h3>

              <div className="pt-1 flex items-center justify-between gap-2 text-xs">
                <span className="text-[11px] text-muted font-mono cv-surface-panel px-2 py-0.5 rounded-md truncate max-w-[18ch]">
                  {cert.verificationId}
                </span>

                <a
                  href={`/#verify`}
                  className="font-semibold hover:underline inline-flex items-center gap-1 text-[11px]"
                  style={{ color: "var(--tint-violet)" }}
                >
                  <span>Verify</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
