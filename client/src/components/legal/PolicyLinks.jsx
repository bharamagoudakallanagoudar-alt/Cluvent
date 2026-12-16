import { Link } from "react-router-dom";

export default function PolicyLinks() {
  return (
    <p className="policy-links text-center text-[11px] text-muted">
      <Link to="/privacy" className="underline hover:text-accent">Privacy Policy</Link>
      <span aria-hidden="true"> · </span>
      <Link to="/terms" className="underline hover:text-accent">Terms</Link>
    </p>
  );
}
