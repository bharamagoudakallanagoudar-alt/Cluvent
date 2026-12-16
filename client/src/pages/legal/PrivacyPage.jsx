import { LegalPageShell } from "./LegalPage.jsx";

export default function PrivacyPage() {
  return (
    <LegalPageShell title="Privacy Policy">
      <section><h2>Information Cluvent stores</h2><p>For an account, Cluvent stores your name, college email, role, password hash when you use password sign-in, Google account subject when linked, and profile details such as branch, year, section and roll number when provided. The app also stores club assignment, account approval status, profile verification details, skills earned and activity-point totals. Your browser stores a signed authentication token in local storage while you are signed in.</p><p>When you use event features, Cluvent stores event registrations and their status, QR ticket data, check-in and attendance records, certificates, activity-point ledger entries and volunteer applications or hours where those features are used. The append-only audit log stores the acting user and role, action, target and action details.</p><p>Login activity records include IP address, device type, browser, operating system, session identifier, success or failure, and login/logout times. Login logs are retained for 90 days by the configured retention job.</p></section>
      <section><h2>Why this information is used</h2><p>Account and event data support sign-in, role access, event registration, entry scanning, certificates, volunteer coordination and activity-point review. Login and audit records support account security and operational review. Cluvent does not process payments.</p><p>Google Identity Services is loaded for Google sign-in. The application code does not include an analytics or advertising tracking script.</p></section>
      <section><h2>How long other records are kept</h2><p>Retention periods for account profiles, registrations, QR ticket records, certificates, activity points, volunteer records and audit logs: [PLACEHOLDER: retention period].</p></section>
      <section><h2>Correction or deletion requests</h2><p>To request correction or deletion of account information, contact [PLACEHOLDER contact]. Cluvent does not currently provide a self-service account deletion route.</p><p>Grievance contact: [PLACEHOLDER].</p></section>
      <section><h2>Questions</h2><p>Privacy contact: [PLACEHOLDER contact].</p></section>
    </LegalPageShell>
  );
}
