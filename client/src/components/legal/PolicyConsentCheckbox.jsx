import { useId } from "react";
import { Link } from "react-router-dom";

export default function PolicyConsentCheckbox({ checked, onChange, required = true }) {
  const id = useId();

  return (
    <div className="policy-consent">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        required={required}
        data-testid="policy-consent-checkbox"
        className="mt-0.5 h-4 w-4 shrink-0 accent-accent focus-visible:outline-2 focus-visible:outline-accent"
      />
      <label htmlFor={id} className="text-xs leading-relaxed text-muted">
        I have read and agree to the <Link to="/privacy" className="font-semibold text-accent underline">Privacy Policy</Link> and <Link to="/terms" className="font-semibold text-accent underline">Terms</Link>.
      </label>
    </div>
  );
}
