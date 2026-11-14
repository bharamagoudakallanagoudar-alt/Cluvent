/* global process */
import { formatEventSchedule } from "../src/utils/dateFormatter.js";

const testCases = [
  {
    name: "1. Same-day event in IST (10:00 AM - 05:00 PM IST)",
    event: {
      startTime: "2026-11-20T04:30:00.000Z",
      endTime: "2026-11-20T11:30:00.000Z",
    },
  },
  {
    name: "2. Multi-day event crossing midnight IST",
    event: {
      startTime: "2026-11-20T10:00:00.000Z",
      endTime: "2026-11-21T02:00:00.000Z",
    },
  },
  {
    name: "3. Event near 18:30 UTC (crosses midnight IST: 23:30 IST to 00:30 IST next day)",
    event: {
      startTime: "2026-11-20T18:00:00.000Z",
      endTime: "2026-11-20T19:00:00.000Z",
    },
  },
];

console.log(`CURRENT PROCESS TZ: ${process.env.TZ || "Default (system)"}`);
testCases.forEach((tc) => {
  const result = formatEventSchedule(tc.event);
  console.log(`[${tc.name}]`);
  console.log(`  primary:   "${result.primary}"`);
  console.log(`  secondary: "${result.secondary}"`);
  console.log(`  isMultiDay: ${result.isMultiDay}`);
});
