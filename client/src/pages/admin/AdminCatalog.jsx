import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, MapPin, Plus, Tags } from "lucide-react";
import {
  createAdminActivityCategory,
  createAdminVenue,
  deactivateAdminVenue,
  getAdminActivityCategories,
  getAdminVenues,
  updateAdminActivityCategory,
  updateAdminVenue,
} from "../../api/admin.js";

const inputClass = "w-full rounded-xl border border-line bg-glass px-3 py-2 text-xs text-ink focus-visible:outline-2 focus-visible:outline-accent";
const buttonClass = "inline-flex items-center justify-center gap-1.5 rounded-xl bg-accent px-3 py-2 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50";

export default function AdminCatalog() {
  const [venues, setVenues] = useState([]);
  const [categories, setCategories] = useState([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [venueForm, setVenueForm] = useState({ name: "", capacity: "" });
  const [categoryForm, setCategoryForm] = useState({ name: "", categoryCode: "", group: "college_events", description: "", optionName: "", optionPoints: 1 });

  const load = useCallback(async () => {
    setError("");
    try {
      const [venueRes, categoryRes] = await Promise.all([getAdminVenues(), getAdminActivityCategories()]);
      setVenues(venueRes?.data?.venues || []);
      setCategories(categoryRes?.data?.categories || []);
    } catch (err) {
      setError(err.message || "Could not load venue and category settings.");
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const run = async (action, successMessage) => {
    setBusy(true); setError(""); setNotice("");
    try { await action(); await load(); setNotice(successMessage); }
    catch (err) { setError(err.message || "The change could not be saved."); }
    finally { setBusy(false); }
  };

  const saveVenue = (event) => {
    event.preventDefault();
    run(() => createAdminVenue({ name: venueForm.name.trim(), capacity: Number(venueForm.capacity) }), "Venue added.").then(() => setVenueForm({ name: "", capacity: "" }));
  };

  const saveCategory = (event) => {
    event.preventDefault();
    const code = categoryForm.categoryCode.trim().toUpperCase();
    run(() => createAdminActivityCategory({
      name: categoryForm.name.trim(), categoryCode: code, group: categoryForm.group,
      description: categoryForm.description.trim(), maxPointsPerCategory: Number(categoryForm.optionPoints),
      options: [{ optionKey: code + "_OPTION", name: categoryForm.optionName.trim(), points: Number(categoryForm.optionPoints) }],
    }), "Activity category added.").then(() => setCategoryForm({ name: "", categoryCode: "", group: "college_events", description: "", optionName: "", optionPoints: 1 }));
  };

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to="/admin" className="mb-3 inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-ink"><ArrowLeft className="h-4 w-4" /> Admin dashboard</Link>
          <h1 className="text-2xl font-bold text-ink">Venues & activity categories</h1>
          <p className="mt-1 text-sm text-muted">Maintain event locations and the activity points catalogue.</p>
        </div>
      </div>
      {error && <div role="alert" className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-700">{error}</div>}
      {notice && <div role="status" className="mb-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-700">{notice}</div>}

      <div className="grid gap-6 xl:grid-cols-2">
        <section className="glass-panel rounded-2xl border border-line p-5">
          <h2 className="mb-4 flex items-center gap-2 text-lg font-bold text-ink"><MapPin className="h-5 w-5 text-accent" />Venues</h2>
          <form onSubmit={saveVenue} className="mb-5 grid gap-3 sm:grid-cols-[1fr_140px_auto]">
            <input aria-label="Venue name" className={inputClass} required maxLength={100} placeholder="Venue name" value={venueForm.name} onChange={(e) => setVenueForm({ ...venueForm, name: e.target.value })} />
            <input aria-label="Capacity" className={inputClass} required type="number" min="1" max="100000" placeholder="Capacity" value={venueForm.capacity} onChange={(e) => setVenueForm({ ...venueForm, capacity: e.target.value })} />
            <button className={buttonClass} disabled={busy}><Plus className="h-4 w-4" /> Add</button>
          </form>
          <ul className="divide-y divide-line">
            {venues.map((venue) => <li key={venue._id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div><p className="font-semibold text-ink">{venue.name}</p><p className="text-xs text-muted">Capacity {venue.capacity} · {venue.active ? "Active" : "Inactive"}</p></div>
              <div className="flex gap-2">
                {venue.active && <button className="rounded-lg border border-line px-3 py-1.5 text-xs font-semibold text-ink" disabled={busy} onClick={() => { const capacity = window.prompt("New capacity", String(venue.capacity)); if (capacity !== null) run(() => updateAdminVenue(venue._id, { name: venue.name, capacity: Number(capacity), active: true }), "Venue updated."); }}>Edit capacity</button>}
                <button className="rounded-lg border border-line px-3 py-1.5 text-xs font-semibold text-ink" disabled={busy} onClick={() => run(venue.active ? () => deactivateAdminVenue(venue._id) : () => updateAdminVenue(venue._id, { name: venue.name, capacity: venue.capacity, active: true }), venue.active ? "Venue deactivated." : "Venue reactivated.")}>{venue.active ? "Deactivate" : "Reactivate"}</button>
              </div>
            </li>)}
            {!venues.length && <li className="py-4 text-sm text-muted">No venues found.</li>}
          </ul>
        </section>

        <section className="glass-panel rounded-2xl border border-line p-5">
          <h2 className="mb-4 flex items-center gap-2 text-lg font-bold text-ink"><Tags className="h-5 w-5 text-accent" />Activity categories</h2>
          <form onSubmit={saveCategory} className="mb-5 grid gap-3 sm:grid-cols-2">
            <input aria-label="Category name" className={inputClass} required maxLength={100} placeholder="Category name" value={categoryForm.name} onChange={(e) => setCategoryForm({ ...categoryForm, name: e.target.value })} />
            <input aria-label="Category code" className={inputClass} required pattern="[A-Za-z0-9_]+" placeholder="CATEGORY_CODE" value={categoryForm.categoryCode} onChange={(e) => setCategoryForm({ ...categoryForm, categoryCode: e.target.value })} />
            <select aria-label="Category group" className={inputClass} value={categoryForm.group} onChange={(e) => setCategoryForm({ ...categoryForm, group: e.target.value })}><option value="college_events">College events</option><option value="ngo_volunteering">NGO volunteering</option></select>
            <input aria-label="Activity option" className={inputClass} required placeholder="Activity option" value={categoryForm.optionName} onChange={(e) => setCategoryForm({ ...categoryForm, optionName: e.target.value })} />
            <input aria-label="Points" className={inputClass} required type="number" min="1" max="20" value={categoryForm.optionPoints} onChange={(e) => setCategoryForm({ ...categoryForm, optionPoints: Number(e.target.value) })} />
            <button className={buttonClass} disabled={busy}><Plus className="h-4 w-4" /> Add category</button>
          </form>
          <ul className="divide-y divide-line">
            {categories.map((category) => <li key={category._id} className="flex items-center justify-between gap-3 py-3">
              <div><p className="font-semibold text-ink">{category.name}</p><p className="text-xs text-muted">{category.categoryCode} · {category.group.replaceAll("_", " ")} · {category.active ? "Active" : "Inactive"}</p></div>
              <button className="rounded-lg border border-line px-3 py-1.5 text-xs font-semibold text-ink" disabled={busy} onClick={() => run(() => updateAdminActivityCategory(category._id, { active: !category.active }), category.active ? "Category deactivated." : "Category activated.")}>{category.active ? "Deactivate" : "Activate"}</button>
            </li>)}
            {!categories.length && <li className="py-4 text-sm text-muted">No activity categories found.</li>}
          </ul>
        </section>
      </div>
    </div>
  );
}
