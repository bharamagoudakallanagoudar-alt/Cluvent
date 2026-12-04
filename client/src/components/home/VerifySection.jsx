import { useState } from "react";
import { api } from "../../api/client.js";
import { Award, CheckCircle2, XCircle, Search, Loader2 } from "lucide-react";

export default function VerifySection() {
  const [verificationId, setVerificationId] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  const handleVerify = async (e) => {
    e.preventDefault();
    setError(null);
    setResult(null);

    const normalizedId = verificationId.trim().toLowerCase();

    // 32-hex format validation
    if (!/^[a-f0-9]{32}$/.test(normalizedId)) {
      setError("Verification ID must be exactly 32 hexadecimal characters (0-9, a-f).");
      return;
    }

    setLoading(true);

    try {
      const res = await api.get(`/verify/${normalizedId}`);
      if (res.success && res.data) {
        setResult(res.data);
      } else {
        setError(res.message || "Certificate not found or invalid verification ID.");
      }
    } catch (err) {
      setError(err.message || "Certificate not found or invalid verification ID.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <section id="verify" className="py-12 scroll-mt-20">
      <div className="cv-card rounded-3xl p-6 sm:p-10">
        <div className="max-w-2xl mx-auto text-center">
          <div className="w-12 h-12 rounded-2xl cv-tint-accent flex items-center justify-center mx-auto mb-3">
            <Award className="w-6 h-6" aria-hidden="true" />
          </div>
          <span className="text-eyebrow text-accent block mb-1">Verify</span>
          <h2 className="text-h2 text-ink">Check a certificate</h2>
          <p className="text-small text-muted mt-2 max-w-[60ch] mx-auto">
            Paste the 32-character verification ID printed on a Cluvent certificate to confirm it is genuine.
          </p>

          <form onSubmit={handleVerify} className="mt-6 flex flex-col sm:flex-row gap-2 max-w-lg mx-auto">
            <input
              type="text"
              value={verificationId}
              onChange={(e) => setVerificationId(e.target.value)}
              placeholder="e.g. 8f4a2b9c7e1d4f6a9b8c0e2d4f6a8b1c"
              aria-label="Certificate verification ID"
              className="flex-1 px-4 py-2.5 rounded-xl cv-surface-raised text-ink text-xs font-mono placeholder:text-muted focus-visible:outline-2 focus-visible:outline-accent"
              disabled={loading}
            />
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2.5 rounded-xl cv-btn-primary font-semibold text-xs flex items-center justify-center gap-1.5 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Verifying...</span>
                </>
              ) : (
                <>
                  <Search className="w-4 h-4" aria-hidden="true" />
                  <span>Verify</span>
                </>
              )}
            </button>
          </form>

          {/* Verification Results */}
          {error && (
            <div className="mt-6 p-4 rounded-2xl border cv-badge-danger text-xs flex items-center gap-2 max-w-lg mx-auto text-left">
              <XCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {result && (
            <div className="mt-6 p-5 rounded-2xl border cv-badge-success text-ink text-xs max-w-lg mx-auto text-left">
              <div className="flex items-center gap-2 font-bold mb-3">
                <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                <span>Verified BMSCE Certificate</span>
              </div>

              <div className="space-y-1.5 text-[11px] font-mono">
                <div>
                  <span className="text-muted">Recipient:</span>{" "}
                  <strong className="text-ink">{result.studentName}</strong>
                </div>
                <div>
                  <span className="text-muted">Event:</span>{" "}
                  <strong className="text-ink">{result.eventTitle}</strong>
                </div>
                <div>
                  <span className="text-muted">Organizing Club:</span>{" "}
                  <strong className="text-accent">{result.clubName}</strong>
                </div>
                <div>
                  <span className="text-muted">Event Date:</span>{" "}
                  <span className="text-ink">{result.eventDate}</span>
                </div>
                <div>
                  <span className="text-muted">Verification ID:</span>{" "}
                  <span className="text-muted">{result.verificationId}</span>
                </div>
                <div>
                  <span className="text-muted">Status:</span>{" "}
                  <strong
                    style={{
                      color: result.valid ? "var(--cat-social-text)" : "var(--cat-cultural-text)",
                    }}
                  >
                    {result.valid ? "Valid & Active" : "Revoked"}
                  </strong>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

