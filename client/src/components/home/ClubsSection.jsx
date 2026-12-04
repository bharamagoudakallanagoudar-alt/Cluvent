import { useEffect, useState } from "react";
import { Pause, Play } from "lucide-react";
import { api } from "../../api/client.js";
import { normalizePublicClubs, shouldUseClubsMarquee } from "../../utils/landingHelpers.js";

const CLUB_TINT_CLASSES = ["cv-tint-accent", "cv-tint-violet", "cv-tint-teal"];

function ClubLogoTile({ club, index }) {
  const [imgFailed, setImgFailed] = useState(false);
  const tintClass = CLUB_TINT_CLASSES[index % CLUB_TINT_CLASSES.length];
  const hasHttpsLogo =
    Boolean(club.logo) && /^https:\/\//i.test(club.logo) && !imgFailed;

  if (hasHttpsLogo) {
    return (
      <div className="w-11 h-11 rounded-2xl overflow-hidden border border-line cv-surface-panel flex items-center justify-center shrink-0">
        <img
          src={club.logo}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`w-11 h-11 rounded-2xl font-bold text-small flex items-center justify-center shrink-0 ${tintClass}`}
      aria-hidden="true"
    >
      {club.name.charAt(0).toUpperCase()}
    </div>
  );
}

function ClubCard({ club, index, className = "" }) {
  return (
    <article
      className={`cv-card cv-card-interactive rounded-3xl p-6 flex flex-col justify-between min-h-[196px] ${className}`}
    >
      <div>
        <div className="mb-4">
          <ClubLogoTile club={club} index={index} />
        </div>
        <h3 className="text-h3 text-ink mb-2 line-clamp-1" title={club.name}>
          {club.name}
        </h3>
        <p className="text-small text-muted line-clamp-3 leading-relaxed max-w-[60ch]">
          {club.description || "Registered student club at BMS College of Engineering."}
        </p>
      </div>
    </article>
  );
}

export default function ClubsSection() {
  const [clubs, setClubs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [marqueePaused, setMarqueePaused] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    async function loadClubs() {
      try {
        const res = await api.get("/public/clubs", {
          skipAuth: true,
          signal: controller.signal,
        });
        setClubs(normalizePublicClubs(res?.data?.clubs));
        setHasError(false);
      } catch (err) {
        if (err?.name === "AbortError" || controller.signal.aborted) return;
        setHasError(true);
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadClubs();
    return () => controller.abort();
  }, []);

  const useMarquee = !loading && !hasError && shouldUseClubsMarquee(clubs);

  return (
    <section id="clubs" className="py-12 scroll-mt-20">
      <div className="flex flex-col sm:flex-row items-start sm:items-end justify-between gap-3 mb-8">
        <div>
          <span className="text-eyebrow text-accent block mb-1">Clubs</span>
          <h2 className="text-h2 text-ink">Find your people</h2>
          <p className="text-small text-muted mt-1 max-w-[60ch]">
            Technical, cultural, and social chapters running verified events across BMSCE.
          </p>
        </div>

        {useMarquee && (
          <button
            type="button"
            onClick={() => setMarqueePaused((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold cv-btn-secondary focus-visible:outline-2 focus-visible:outline-accent"
          >
            {marqueePaused ? (
              <>
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Play marquee</span>
              </>
            ) : (
              <>
                <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Pause marquee</span>
              </>
            )}
          </button>
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="cv-card rounded-3xl p-6 min-h-[196px] flex flex-col justify-between"
            >
              <div className="w-11 h-11 rounded-2xl cv-skeleton" />
              <div className="space-y-2 mt-4">
                <div className="h-5 w-2/3 rounded cv-skeleton" />
                <div className="h-12 w-full rounded cv-skeleton" />
              </div>
            </div>
          ))}
        </div>
      ) : hasError ? (
        <div className="cv-card rounded-3xl p-8 text-center text-small text-muted">
          Club directory is temporarily unavailable.
        </div>
      ) : clubs.length === 0 ? (
        <div className="cv-card rounded-3xl p-8 text-center text-small text-muted">
          No active clubs published yet.
        </div>
      ) : useMarquee ? (
        <div className="cv-marquee-viewport py-1" data-testid="clubs-marquee">
          <div
            className="cv-marquee-track"
            data-paused={marqueePaused ? "true" : "false"}
            data-testid="clubs-marquee-track"
          >
            {clubs.map((club, index) => (
              <ClubCard
                key={club.id}
                club={club}
                index={index}
                className="w-[270px] sm:w-[290px] shrink-0"
              />
            ))}
            {clubs.map((club, index) => (
              <div
                key={`${club.id}-dup`}
                aria-hidden="true"
                data-marquee-duplicate="true"
                className="cv-marquee-duplicate shrink-0"
              >
                <ClubCard
                  club={club}
                  index={index}
                  className="w-[270px] sm:w-[290px] h-full"
                />
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div
          data-testid="clubs-static-grid"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
        >
          {clubs.map((club, index) => (
            <ClubCard key={club.id} club={club} index={index} />
          ))}
        </div>
      )}
    </section>
  );
}
