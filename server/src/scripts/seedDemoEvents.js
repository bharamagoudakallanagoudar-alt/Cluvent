import "dotenv/config";
import mongoose from "mongoose";
import Event, { EVENT_CATEGORIES } from "../models/Event.js";
import Club from "../models/Club.js";
import Venue from "../models/Venue.js";
import User from "../models/User.js";
import Registration from "../models/Registration.js";
import Certificate from "../models/Certificate.js";
import { findVenueConflicts } from "../services/venueConflict.js";

/**
 * Demo events definition factory.
 * Generates 9 approved events spread over the next 3 weeks across 7 categories.
 * Event 3 intentionally crosses midnight in IST (02:30 PM to 02:30 AM next day).
 */
export function buildDemoEventDefinitions({ clubsMap, venuesMap, adminId, baseTime = Date.now() }) {
  const dayMs = 24 * 60 * 60 * 1000;

  // Helper to create an ISO Date from day offset and IST hour/minute
  // IST is UTC + 5:30 (offset = 5.5 hours)
  const createIstDate = (dayOffset, istHour, istMinute) => {
    const base = new Date(baseTime + dayOffset * dayMs);
    // Format YYYY-MM-DD in IST
    const year = base.getUTCFullYear();
    const month = String(base.getUTCMonth() + 1).padStart(2, "0");
    const day = String(base.getUTCDate()).padStart(2, "0");
    const h = String(istHour).padStart(2, "0");
    const m = String(istMinute).padStart(2, "0");
    return new Date(`${year}-${month}-${day}T${h}:${m}:00+05:30`);
  };

  const getClub = (name) => {
    const found = clubsMap.get(name);
    if (!found) throw new Error(`Required club '${name}' not found. Run 'npm run seed' first.`);
    return found._id;
  };

  const getVenue = (name) => {
    const found = venuesMap.get(name);
    if (!found) throw new Error(`Required venue '${name}' not found. Run 'npm run seed' first.`);
    return found;
  };

  const definitions = [
    {
      title: "[Demo] Full-Stack TypeScript & Cloud Architecture Bootcamp",
      description: "Deep dive into production-ready TypeScript, Docker containerization, and modern distributed systems.",
      category: "Technical",
      clubName: "Protocol Club",
      venueName: "Library Seminar Hall",
      start: createIstDate(2, 10, 0),
      end: createIstDate(2, 13, 0),
      deadlineOffsetHours: 4,
      seatLimit: 80,
      skillsTagged: ["TypeScript", "Node.js", "Docker", "System Design"],
      activityPoints: 0,
    },
    {
      title: "[Demo] Hands-on Cloud Native & Kubernetes Workshop",
      description: "Interactive lab deploying microservices to Kubernetes clusters with real-time scaling and telemetry.",
      category: "Workshop",
      clubName: "IEEE BMSCE Student Branch",
      venueName: "Mechanical Seminar Hall",
      start: createIstDate(4, 14, 0),
      end: createIstDate(4, 17, 30),
      deadlineOffsetHours: 6,
      seatLimit: 60,
      skillsTagged: ["Kubernetes", "DevOps", "Microservices", "Cloud"],
      activityPoints: 0,
    },
    {
      // Crosses midnight: 02:30 PM on Day 6 to 02:30 AM on Day 7 IST
      title: "[Demo] BMSCE Overnight AI & Web3 Hackathon",
      description: "A high-intensity 12-hour building sprint focusing on generative AI agents and decentralised protocols.",
      category: "Hackathon",
      clubName: "Protocol Club",
      venueName: "Dr. B.S. Narayan Memorial Hall",
      start: createIstDate(6, 14, 30),
      end: new Date(createIstDate(6, 14, 30).getTime() + 12 * 60 * 60 * 1000), // Day 7 02:30 AM IST
      deadlineOffsetHours: 12,
      seatLimit: 200,
      skillsTagged: ["Artificial Intelligence", "Solidity", "FastAPI", "Full-Stack"],
      activityPoints: 0,
    },
    {
      title: "[Demo] Ninaad Classical Raga & Fusion Music Evening",
      description: "An evening of Hindustani and Carnatic instrumental recitals followed by contemporary fusion ensembles.",
      category: "Cultural",
      clubName: "Ninaad",
      venueName: "Platinum Jubilee Block Hall",
      start: createIstDate(9, 18, 0),
      end: createIstDate(9, 21, 30),
      deadlineOffsetHours: 6,
      seatLimit: 150,
      skillsTagged: ["Classical Music", "Stage Performance", "Cultural Heritage"],
      activityPoints: 0,
    },
    {
      title: "[Demo] Inter-Department Badminton Tournament 2026",
      description: "Annual campus doubles and singles tournament across all engineering and management departments.",
      category: "Sports",
      clubName: "Rotaract Club of BMSCE",
      venueName: "Indoor Sports Complex",
      start: createIstDate(12, 9, 0),
      end: createIstDate(12, 17, 0),
      deadlineOffsetHours: 24,
      seatLimit: 100,
      skillsTagged: ["Sportsmanship", "Teamwork", "Physical Fitness"],
      activityPoints: 0,
    },
    {
      title: "[Demo] Campus Health & Voluntary Blood Donation Drive",
      description: "Annual life-saving community drive in collaboration with Rotary Blood Bank and BMS Hospital.",
      category: "Social",
      clubName: "Rotaract Club of BMSCE",
      venueName: "Library Seminar Hall",
      start: createIstDate(15, 10, 0),
      end: createIstDate(15, 16, 0),
      deadlineOffsetHours: 12,
      seatLimit: 120,
      skillsTagged: ["Community Service", "Healthcare", "Leadership"],
      activityPoints: 0,
    },
    {
      title: "[Demo] Advanced Competitive Programming & Graph Algorithms",
      description: "Mastering advanced algorithmic techniques, network flows, and tree decomposition for ICPC.",
      category: "Technical",
      clubName: "Pentagram",
      venueName: "Mechanical Seminar Hall",
      start: createIstDate(17, 14, 0),
      end: createIstDate(17, 17, 0),
      deadlineOffsetHours: 6,
      seatLimit: 75,
      skillsTagged: ["Algorithms", "Data Structures", "Dynamic Programming"],
      activityPoints: 0,
    },
    {
      title: "[Demo] Autonomous Robotics & Drone Navigation Lab",
      description: "Hands-on flight dynamics, sensor fusion, and computer vision for autonomous indoor quadcopters.",
      category: "Workshop",
      clubName: "IEEE BMSCE Student Branch",
      venueName: "Platinum Jubilee Block Hall",
      start: createIstDate(19, 11, 0),
      end: createIstDate(19, 15, 0),
      deadlineOffsetHours: 6,
      seatLimit: 90,
      skillsTagged: ["Robotics", "Embedded Systems", "Sensors", "C++"],
      activityPoints: 0,
    },
    {
      title: "[Demo] Annual Mathematical Society Symposium & Colloquium",
      description: "Exploring mathematical modelling in computational biology, cryptography, and modern economics.",
      category: "General",
      clubName: "Pentagram",
      venueName: "Dr. B.S. Narayan Memorial Hall",
      start: createIstDate(21, 10, 30),
      end: createIstDate(21, 14, 30),
      deadlineOffsetHours: 12,
      seatLimit: 180,
      skillsTagged: ["Analytical Thinking", "Applied Mathematics", "Research"],
      activityPoints: 0,
    },
  ];

  return definitions.map((def) => {
    if (!EVENT_CATEGORIES.includes(def.category)) {
      throw new Error(`Demo event category '${def.category}' is not valid in EVENT_CATEGORIES`);
    }
    const venue = getVenue(def.venueName);
    const clubId = getClub(def.clubName);
    const deadline = new Date(def.start.getTime() - def.deadlineOffsetHours * 60 * 60 * 1000);

    return {
      title: def.title,
      description: def.description,
      category: def.category,
      clubId,
      venueId: venue._id,
      venueName: def.venueName,
      clubName: def.clubName,
      startTime: def.start,
      endTime: def.end,
      registrationDeadline: deadline,
      seatLimit: Math.min(def.seatLimit, venue.capacity),
      skillsTagged: def.skillsTagged,
      activityPoints: def.activityPoints,
      status: "approved",
      archived: false,
      posterUrl: "",
      createdBy: adminId,
    };
  });
}

/**
 * Executes the demo events seed or remove operation.
 * Supports programmatic execution for unit testing.
 */
export async function runDemoEventsSeed({
  isApply = false,
  isRemove = false,
  isRefreshDates = false,
  mongoUri = null,
  log = true,
  baseTime = Date.now(),
} = {}) {
  if (isRemove && isRefreshDates) {
    throw new Error("Use either '--remove' or '--refresh-dates', not both.");
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to run demo events seed script in production environment!");
  }

  const uri = mongoUri || process.env.MONGO_URI;
  if (!uri) {
    throw new Error("MONGO_URI environment variable is required.");
  }

  const shouldDisconnect = mongoose.connection.readyState === 0;
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(uri);
  }

  const logger = (...args) => {
    if (log) console.log(...args);
  };

  logger("====================================================");
  if (isRemove) {
    logger(`ACTION: REMOVE DEMO EVENTS (${isApply ? "LIVE EXECUTION" : "DRY-RUN"})`);
  } else {
    logger(`ACTION: SEED DEMO EVENTS (${isApply ? "LIVE EXECUTION" : "DRY-RUN"})`);
  }
  if (!isApply) {
    logger("Mode: DRY-RUN (Preview only - no changes will be made).");
    logger("Pass '--apply' to persist changes to the database.");
  }
  logger("====================================================");

  // Look up admin user
  const adminUser = await User.findOne({ role: "admin" });
  if (!adminUser) {
    throw new Error("Admin user not found. Please run 'npm run seed' first to seed initial users.");
  }

  // 1. Remove Mode
  if (isRemove) {
    const query = {
      title: /^\[Demo\] /,
      createdBy: adminUser._id,
    };

    const existingDemoEvents = await Event.find(query, null, { includeArchived: true });
    logger(`Found ${existingDemoEvents.length} demo event(s) matching prefix '[Demo] ' and admin createdBy.`);

    if (existingDemoEvents.length === 0) {
      logger("No demo events found to remove.");
      if (shouldDisconnect) await mongoose.disconnect();
      return { action: "remove", count: 0, applied: isApply };
    }

    existingDemoEvents.forEach((e) => {
      logger(`  - [${e._id}] "${e.title}" (${e.category})`);
    });

    const demoEventIds = existingDemoEvents.map((e) => e._id);
    const [totalRegistrations, attendedRegistrations, totalCertificates] = await Promise.all([
      Registration.countDocuments({ eventId: { $in: demoEventIds } }),
      Registration.countDocuments({ eventId: { $in: demoEventIds }, attended: true }),
      Certificate.countDocuments({ eventId: { $in: demoEventIds } }),
    ]);

    const hasAssociatedRecords =
      totalRegistrations > 0 || attendedRegistrations > 0 || totalCertificates > 0;

    if (hasAssociatedRecords) {
      const recordsBreakdown =
        `${totalRegistrations} registration(s), ` +
        `${attendedRegistrations} attendance check-in(s), ` +
        `${totalCertificates} certificate(s)`;

      if (isApply) {
        const errorMsg =
          `Refusing to remove demo events: existing associated records detected (${recordsBreakdown}). ` +
          `Demo events with active student records cannot be deleted.`;
        logger(`\n[ABORTED]: ${errorMsg}`);
        if (shouldDisconnect) await mongoose.disconnect();
        throw new Error(errorMsg);
      } else {
        logger(
          `\n[WARNING]: Detected associated records for these demo events (${recordsBreakdown}). ` +
            `'--remove --apply' will refuse deletion until these records are cleaned.`
        );
      }
    }

    if (isApply) {
      const deleteResult = await Event.deleteMany(query);
      logger(`\nSuccessfully deleted ${deleteResult.deletedCount} demo event(s).`);
      if (shouldDisconnect) await mongoose.disconnect();
      return { action: "remove", count: deleteResult.deletedCount, applied: true };
    } else {
      logger("\nDry-run complete. Run with '--remove --apply' to delete these events.");
      if (shouldDisconnect) await mongoose.disconnect();
      return { action: "remove", count: existingDemoEvents.length, applied: false };
    }
  }

  // 2. Seed Mode
  const clubs = await Club.find();
  const venues = await Venue.find({ active: true });

  if (clubs.length === 0 || venues.length === 0) {
    throw new Error("Required clubs or active venues missing. Please run 'npm run seed' first.");
  }

  const clubsMap = new Map(clubs.map((c) => [c.name, c]));
  const venuesMap = new Map(venues.map((v) => [v.name, v]));

  const demoDefinitions = buildDemoEventDefinitions({
    clubsMap,
    venuesMap,
    adminId: adminUser._id,
    baseTime,
  });

  if (isRefreshDates) {
    logger(`Refreshing dates for demo events (${isApply ? "APPLY" : "DRY-RUN"}).`);
    const demoQuery = {
      title: /^\[Demo\] /,
      createdBy: adminUser._id,
    };
    const existingDemoEvents = await Event.find(demoQuery, null, { includeArchived: true }).sort({ title: 1 });
    const definitionsByTitle = new Map(demoDefinitions.map((definition) => [definition.title, definition]));
    let updatedCount = 0;
    let skippedCount = 0;
    let eligibleCount = 0;

    logger(`Found ${existingDemoEvents.length} matching demo event(s).`);
    for (const event of existingDemoEvents) {
      const definition = definitionsByTitle.get(event.title);
      if (!definition) {
        skippedCount++;
        logger(`  - Skipped "${event.title}": no current seed schedule definition exists.`);
        continue;
      }

      logger(
        `  - "${event.title}"` +
          `\n     Start: ${event.startTime.toISOString()} -> ${definition.startTime.toISOString()}` +
          `\n     End: ${event.endTime.toISOString()} -> ${definition.endTime.toISOString()}` +
          `\n     Registration deadline: ${event.registrationDeadline?.toISOString() || "none"} -> ${definition.registrationDeadline.toISOString()}`
      );

      const datesAlreadyMatch =
        event.startTime.getTime() === definition.startTime.getTime() &&
        event.endTime.getTime() === definition.endTime.getTime() &&
        event.registrationDeadline?.getTime() === definition.registrationDeadline.getTime();
      if (datesAlreadyMatch) {
        skippedCount++;
        logger("     Skipped: dates already match the current seed schedule (no-op).");
        continue;
      }

      const conflicts = await findVenueConflicts({
        venueId: event.venueId,
        startTime: definition.startTime,
        endTime: definition.endTime,
        excludeEventId: event._id,
      });
      if (conflicts.length > 0) {
        skippedCount++;
        const conflict = conflicts[0];
        logger(
          `     Skipped: venue clash with "${conflict.title}" ` +
            `(${conflict.startTime.toISOString()} - ${conflict.endTime.toISOString()}).`
        );
        continue;
      }

      if (!isApply) {
        eligibleCount++;
        continue;
      }

      const updateResult = await Event.updateOne(
        { ...demoQuery, _id: event._id },
        {
          $set: {
            startTime: definition.startTime,
            endTime: definition.endTime,
            registrationDeadline: definition.registrationDeadline,
          },
        },
        { runValidators: true, timestamps: false, includeArchived: true }
      );

      if (updateResult.modifiedCount === 1) {
        updatedCount++;
      } else {
        skippedCount++;
        logger("     Skipped: event no longer matched the refresh query.");
      }
    }

    logger(
      `\nSummary: updated ${updatedCount}, skipped ${skippedCount}` +
        (!isApply ? `; ${eligibleCount} eligible (dry-run, no writes)` : ".")
    );
    if (shouldDisconnect) await mongoose.disconnect();
    return {
      action: "refresh-dates",
      updated: updatedCount,
      skipped: skippedCount,
      eligible: eligibleCount,
      applied: isApply,
    };
  }

  logger(`Generated ${demoDefinitions.length} demo event definition(s):`);
  demoDefinitions.forEach((d, idx) => {
    const isMultiDay = d.startTime.toDateString() !== d.endTime.toDateString();
    logger(
      `  ${idx + 1}. "${d.title}"` +
        `\n     Category: ${d.category} | Venue: ${d.venueName} | Seats: ${d.seatLimit}` +
        `\n     Start: ${d.startTime.toISOString()} | End: ${d.endTime.toISOString()}` +
        (isMultiDay ? " [Crosses Midnight]" : "")
    );
  });

  if (isApply) {
    logger("\nApplying inserts...");
    let insertedCount = 0;

    for (const def of demoDefinitions) {
      // Check if already seeded by exact title and createdBy to keep idempotent
      const existing = await Event.findOne({ title: def.title, createdBy: adminUser._id });
      if (!existing) {
        await Event.create(def);
        insertedCount++;
      } else {
        logger(`  - Event "${def.title}" already exists, skipping.`);
      }
    }

    logger(`\nSuccessfully inserted ${insertedCount} new demo event(s).`);
    if (shouldDisconnect) await mongoose.disconnect();
    return { action: "seed", count: insertedCount, applied: true };
  } else {
    logger("\nDry-run complete. Run with '--apply' to insert these events.");
    if (shouldDisconnect) await mongoose.disconnect();
    return { action: "seed", count: demoDefinitions.length, applied: false };
  }
}

// Allow direct CLI execution
if (process.argv[1]?.endsWith("seedDemoEvents.js")) {
  if (process.env.NODE_ENV === "production") {
    console.error("Refusing to run demo events seed script in production environment!");
    process.exit(1);
  }

  const isApply = process.argv.includes("--apply");
  const isRemove = process.argv.includes("--remove");
  const isRefreshDates = process.argv.includes("--refresh-dates");

  runDemoEventsSeed({ isApply, isRemove, isRefreshDates })
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("\n[Seed Demo Events Error]:", err.message);
      process.exit(1);
    });
}
