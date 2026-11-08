/**
 * Lightweight, zero-dependency User-Agent parser.
 * Extracts deviceType, browser, and os.
 * Raw User-Agent string is NEVER persisted.
 */
export function parseUserAgent(ua = "") {
  if (typeof ua !== "string" || !ua.trim()) {
    return {
      deviceType: "desktop",
      browser: "Unknown",
      os: "Unknown",
    };
  }

  const uaString = ua.trim();

  // 1. Device Type
  let deviceType = "desktop";
  if (/(ipad|tablet|(android(?!.*mobile))|(windows(?!.*phone)(.*touch))|kindle|playbook|silk)/i.test(uaString)) {
    deviceType = "tablet";
  } else if (/(mobile|iphone|ipod|android|blackberry|opera mini|opera mobi|iemobile|windows phone)/i.test(uaString)) {
    deviceType = "mobile";
  }

  // 2. OS
  let os = "Unknown";
  if (/windows/i.test(uaString)) {
    os = "Windows";
  } else if (/iphone|ipad|ipod|cpu (iphone )?os/i.test(uaString)) {
    os = "iOS";
  } else if (/android/i.test(uaString)) {
    os = "Android";
  } else if (/macintosh|mac os x/i.test(uaString)) {
    os = "macOS";
  } else if (/linux/i.test(uaString)) {
    os = "Linux";
  }

  // 3. Browser
  let browser = "Unknown";
  if (/edg(e|a|ios)?\//i.test(uaString)) {
    browser = "Edge";
  } else if (/opr\/|opera/i.test(uaString)) {
    browser = "Opera";
  } else if (/chrome|crios/i.test(uaString)) {
    browser = "Chrome";
  } else if (/firefox|fxios/i.test(uaString)) {
    browser = "Firefox";
  } else if (/safari/i.test(uaString) && !/chrome|crios/i.test(uaString)) {
    browser = "Safari";
  }

  return {
    deviceType,
    browser,
    os,
  };
}

