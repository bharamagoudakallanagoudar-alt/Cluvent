import { useEffect, useState } from "react";
import { api } from "../api/client.js";

export function usePolicyVersion() {
  const [policyVersion, setPolicyVersion] = useState(null);

  useEffect(() => {
    let active = true;
    api.get("/legal/policy", { skipAuth: true })
      .then((response) => {
        const version = response?.data?.policyVersion;
        if (active && typeof version === "string" && version.trim()) {
          setPolicyVersion(version.trim());
        } else if (active) {
          setPolicyVersion("unavailable");
        }
      })
      .catch(() => {
        if (active) setPolicyVersion("unavailable");
      });
    return () => { active = false; };
  }, []);

  return policyVersion;
}
