import { LegalPageShell } from "./LegalPage.jsx";

export default function TermsPage() {
  return (
    <LegalPageShell title="Terms">
      <section><h2>Using Cluvent</h2><p>Cluvent is a BMSCE student project for discovering campus events and managing club and student event workflows. Sign in with an account and role assigned to you. Keep your login credentials and QR ticket private, and use the platform for college event activity.</p></section>
      <section><h2>Registrations and cancellation</h2><p>Event registration is subject to seat availability and any event-specific deadline. A student may cancel a registered booking before the event starts. Cancellation is unavailable after the event has started. Waitlisted bookings follow their separate status and are not treated as registered bookings.</p></section>
      <section><h2>Attendance, certificates and activity points</h2><p>QR tickets are used by event staff to check attendance. Certificates and points depend on the event workflow and applicable verification. Club leads may propose points after an event; a Proctor reviews and verifies them. Pending points can appear in the displayed total and are marked pending until reviewed. Rejected point entries are revoked.</p><p>Configured point limits depend on student category and activity category. The current application applies an overall degree-student limit of 100 points or 75 for lateral-entry students, group limits of 60 or 40, and a maximum of 20 points in an individual category.</p></section>
      <section><h2>Account requests and support</h2><p>For account correction or deletion requests, contact [PLACEHOLDER contact]. Grievance contact: [PLACEHOLDER]. Retention period for account and event records: [PLACEHOLDER: retention period].</p></section>
      <section><h2>Project status</h2><p>Cluvent is a student project. Some content and features are labeled as sample or may not be available yet. The Privacy Policy and these Terms are drafts pending institutional review.</p></section>
    </LegalPageShell>
  );
}
