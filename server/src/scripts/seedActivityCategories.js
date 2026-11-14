import "dotenv/config";
import mongoose from "mongoose";
import ActivityCategory from "../models/ActivityCategory.js";
import Event from "../models/Event.js";

/**
 * Activity Categories seeded strictly from BMSCE AICTE Guidelines (docs/reference/Activity_points_list.pdf).
 *
 * NOTE: Event types like Sports, Games, or Cultural competitions give NO activity points under
 * these official guidelines unless they match one of these specific approved rows (e.g., COLLEGE_FESTS
 * for UTSAV/PHASESHIFT roles, or NSS_AND_CLUBS for service drives).
 *
 * EXACT 6 CATEGORIES:
 * 1. COLLEGE_FESTS (college_events): Page 1 Clause 2, Page 4 Table 3
 * 2. NSS_AND_CLUBS (ngo_volunteering [VERIFY group]): Page 1 Clause 1, Page 3 Clause 13, Page 4 Table 1
 * 3. CLUB_COORDINATOR (college_events): Page 3 Clause 8
 * 4. PROFESSIONAL_BODIES (college_events): Page 4 Table 2
 * 5. WORKSHOPS_VAC (college_events): Page 3 Clause 9 & 12, Page 5 Table 7
 * 6. HEALTH_WELLBEING (college_events [VERIFY values]): Page 5 Table 6
 */
export const SEED_ACTIVITY_CATEGORIES = [
  {
    name: "Technical and Cultural Fests (PHASESHIFT & UTSAV)",
    categoryCode: "COLLEGE_FESTS",
    group: "college_events",
    maxPointsPerCategory: 20,
    description: "College-level technical and cultural fests like PHASESHIFT and UTSAV (PDF Page 1 Clause 2, Page 4 Table 3).",
    options: [
      // PDF Page 4 Table 3, Role "Core committee" (20 pts, max 20)
      {
        optionKey: "CORE_COMMITTEE",
        name: "Core committee",
        points: 20,
        description: "Core fest leadership committee (PDF Page 4 Table 3, Page 1 Clause 2)",
      },
      // PDF Page 4 Table 3, Role "Senior coordinators" (18 pts, max 20)
      {
        optionKey: "SENIOR_COORDINATOR",
        name: "Senior coordinator",
        points: 18,
        description: "Senior coordinator role in fest (PDF Page 4 Table 3, Page 1 Clause 2)",
      },
      // PDF Page 4 Table 3, Role "Junior coordinators / Event coordinators" (14 pts, max 20)
      {
        optionKey: "JUNIOR_EVENT_COORDINATOR",
        name: "Junior coordinators / Event coordinators",
        points: 14,
        description: "Junior coordinator or event coordinator role (PDF Page 4 Table 3, Page 1 Clause 2)",
      },
      // PDF Page 4 Table 3, Role "Volunteers / Event volunteers" (10 pts, max 20)
      {
        optionKey: "EVENT_VOLUNTEER",
        name: "Volunteers / Event volunteers",
        points: 10,
        description: "Volunteer or event volunteer role (PDF Page 4 Table 3, Page 1 Clause 2)",
      },
      // PDF Page 4 Table 3, Role "Club coordinator" (18 pts, max 20) [VERIFY whether PHASESHIFT has club coordinator]
      {
        optionKey: "FEST_CLUB_COORDINATOR",
        name: "Club coordinator [VERIFY]",
        points: 18,
        description: "Club coordinator role in fest (PDF Page 4 Table 3) [VERIFY whether PHASESHIFT has club coordinator]",
      },
    ],
  },
  {
    name: "NSS and Other Club Activities",
    categoryCode: "NSS_AND_CLUBS",
    group: "ngo_volunteering", // [VERIFY group: Page 1 Clause 1 and Page 3 Clause 13 place NSS and social clubs with NGOs under 40-pt NGO/volunteering cap]
    maxPointsPerCategory: 20,
    description: "NSS, NCC, and recognized social club activities including blood donation and drives (PDF Page 1 Clause 1, Page 4 Table 1).",
    options: [
      // PDF Page 4 Table 1, Activity "Blood Donation" criteria "Once in a semester" (10 pts, max 20)
      {
        optionKey: "BLOOD_DONATION_SEM",
        name: "Blood Donation (Once in a semester)",
        points: 10,
        description: "Blood donation once in a semester (PDF Page 4 Table 1)",
      },
      // PDF Page 4 Table 1, Activity "Blood Donation" criteria "More than once a year" (20 pts, max 20)
      {
        optionKey: "BLOOD_DONATION_ANNUAL",
        name: "Blood Donation (More than once a year)",
        points: 20,
        description: "Blood donation more than once a year (PDF Page 4 Table 1)",
      },
      // PDF Page 4 Table 1, Activity "Book Collection Drive" criteria "Coordinator role" (5 pts, max 20)
      {
        optionKey: "BOOK_DRIVE_COORD_SINGLE",
        name: "Book Collection Drive Coordinator",
        points: 5,
        description: "Book collection drive coordinator role (PDF Page 4 Table 1)",
      },
      // PDF Page 4 Table 1, Activity "Book Collection Drive" criteria "Coordinator role (four or more per year)" (20 pts, max 20)
      {
        optionKey: "BOOK_DRIVE_COORD_MULTI",
        name: "Book Collection Drive Coordinator (4+ per year)",
        points: 20,
        description: "Book collection drive coordinator role four or more per year (PDF Page 4 Table 1)",
      },
      // PDF Page 4 Table 1, Activity "INDEC Activity" criteria "Once in a year" (20 pts, max 20)
      {
        optionKey: "INDEC_ACTIVITY",
        name: "INDEC Activity (Once in a year)",
        points: 20,
        description: "Industrial Engineering Club activity once in a year (PDF Page 4 Table 1)",
      },
    ],
  },
  {
    name: "Club Coordination & Event Organization",
    categoryCode: "CLUB_COORDINATOR",
    group: "college_events",
    maxPointsPerCategory: 20,
    description: "Student coordinator organizing at least 10 events (PDF Page 3 Clause 8).",
    options: [
      // PDF Page 3 Clause 8, "The main coordinator is eligible for 20 points" (20 pts, max 20)
      {
        optionKey: "MAIN_COORDINATOR",
        name: "Main coordinator",
        points: 20,
        description: "Main coordinator organizing >= 10 events (PDF Page 3 Clause 8)",
      },
      // PDF Page 3 Clause 8, "and the coordinator is eligible for 10 activity points" (10 pts, max 20)
      {
        optionKey: "COORDINATOR",
        name: "Coordinator",
        points: 10,
        description: "Coordinator organizing >= 10 events (PDF Page 3 Clause 8)",
      },
    ],
  },
  {
    name: "Professional Body Activities & Coordination",
    categoryCode: "PROFESSIONAL_BODIES",
    group: "college_events",
    maxPointsPerCategory: 20,
    description: "Leadership and organizational roles in professional bodies like IEEE, ACM, etc. (PDF Page 4 Table 2).",
    options: [
      // PDF Page 4 Table 2, Criteria "Chairman / Secretary / Treasurer" (20 pts, max 20)
      {
        optionKey: "LEADERSHIP_CORE",
        name: "Chairman / Secretary / Treasurer",
        points: 20,
        description: "Core leadership: Chairman / Secretary / Treasurer (PDF Page 4 Table 2)",
      },
      // PDF Page 4 Table 2, Criteria "Joint Secretary / Vice Chairman" (20 pts, max 20)
      {
        optionKey: "LEADERSHIP_EXEC",
        name: "Joint Secretary / Vice Chairman",
        points: 20,
        description: "Executive leadership: Joint Secretary / Vice Chairman (PDF Page 4 Table 2)",
      },
      // PDF Page 4 Table 2, Criteria "EC Member" (10 pts, max 20)
      {
        optionKey: "EC_MEMBER",
        name: "EC Member",
        points: 10,
        description: "Executive committee member (PDF Page 4 Table 2)",
      },
    ],
  },
  {
    name: "Seminars, Workshops & Value Added Courses",
    categoryCode: "WORKSHOPS_VAC",
    group: "college_events",
    maxPointsPerCategory: 20,
    description: "Value added courses, workshops, and department seminar organization (PDF Page 3 Clause 9 & 12, Page 5 Table 7).",
    options: [
      // PDF Page 5 Table 7, Value Added Courses criteria "Two weeks or more course" (20 pts, max 20)
      {
        optionKey: "TWO_WEEKS_COURSE",
        name: "Two weeks or more course",
        points: 20,
        description: "Value added course of two weeks or more (PDF Page 5 Table 7)",
      },
      // PDF Page 5 Table 7, Value Added Courses criteria "One week course" (10 pts, max 20)
      {
        optionKey: "ONE_WEEK_COURSE",
        name: "One week course",
        points: 10,
        description: "Value added course of one week (PDF Page 5 Table 7)",
      },
      // PDF Page 3 Clause 12, "Organizing seminar/webinar at the department level: Maximum of 5 activity points" (5 pts, max 20)
      {
        optionKey: "DEPT_SEMINAR_ORGANIZER",
        name: "Department Seminar/Webinar Organizer",
        points: 5,
        description: "Organizing seminar/webinar at the department level (PDF Page 3 Clause 12)",
      },
    ],
  },
  {
    name: "Health Related Activities & Well-being",
    categoryCode: "HEALTH_WELLBEING",
    group: "college_events", // [VERIFY values: Table 6, Page 5 awards points for healthy lifestyle/walkathons]
    maxPointsPerCategory: 20,
    description: "Promoting healthy lifestyle and health-related activities (PDF Page 5 Table 6) [VERIFY values].",
    options: [
      // PDF Page 5 Table 6, Criteria "Walk for 10 days" (20 pts, max 20) [VERIFY values]
      {
        optionKey: "WALK_10_DAYS",
        name: "Walk for 10 days",
        points: 20,
        description: "Walk for 10 days (PDF Page 5 Table 6) [VERIFY values]",
      },
      // PDF Page 5 Table 6, Criteria "Walkathon with 10,000 steps/day (donating via IMPACT app)" (2 pts, max 20) [VERIFY values: 2 pts single walkathon vs 20 pts 10-day]
      {
        optionKey: "WALKATHON_IMPACT",
        name: "Walkathon with 10,000 steps/day (IMPACT app)",
        points: 2,
        description: "Walkathon with 10,000 steps/day donating via IMPACT app (PDF Page 5 Table 6) [VERIFY values: 2 pts single walkathon vs 20 pts 10-day]",
      },
    ],
  },
];

/**
 * Programmatic seeder for ActivityCategory master table.
 */
export async function runSeedActivityCategories(options = {}) {
  const isApply = Boolean(options.isApply || options.apply);
  const isRemove = Boolean(options.isRemove || options.remove);
  const mongoUri = options.mongoUri || null;
  const log = options.log !== false;
  const uri = mongoUri || process.env.MONGO_URI;
  if (!uri && mongoose.connection.readyState === 0) {
    throw new Error("MONGO_URI environment variable is required.");
  }

  const shouldDisconnect = mongoose.connection.readyState === 0;
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(uri);
  }

  const logger = (...args) => {
    if (log) console.log(...args);
  };

  logger("================================================================================");
  logger(`ACTION: ${isRemove ? "REMOVE" : "SEED"} ACTIVITY CATEGORIES (${isApply ? "LIVE EXECUTION" : "DRY-RUN"})`);
  if (!isApply) {
    logger("Mode: DRY-RUN (Preview only - no changes will be made).");
    logger("Pass '--apply' to persist changes to the database.");
  }
  logger("================================================================================");

  // 1. Remove Mode
  if (isRemove) {
    const seededCodes = SEED_ACTIVITY_CATEGORIES.map((c) => c.categoryCode);
    const existing = await ActivityCategory.find({ categoryCode: { $in: seededCodes } });
    logger(`Found ${existing.length} seeded activity categories in database.`);

    if (existing.length === 0) {
      logger("No seeded categories found to remove.");
      if (shouldDisconnect) await mongoose.disconnect();
      return { action: "remove", count: 0, applied: isApply, protectedCount: 0 };
    }

    // Safety guard: Check which categories are referenced by events
    const referencedEvents = await Event.find({
      "activityCategorySnapshot.categoryCode": { $in: seededCodes },
    }).select("activityCategorySnapshot.categoryCode");

    const referencedCodes = new Set(
      referencedEvents.map((e) => e.activityCategorySnapshot?.categoryCode).filter(Boolean)
    );

    const unreferencedCodes = seededCodes.filter((c) => !referencedCodes.has(c));

    if (referencedCodes.size > 0) {
      logger(`\n[SAFETY CHECK] Detected ${referencedCodes.size} category/categories referenced by events:`);
      for (const refCode of referencedCodes) {
        logger(`  - [PROTECTED] [${refCode}] is referenced by active event(s) and will NEVER be removed.`);
      }
    }

    if (unreferencedCodes.length === 0) {
      logger("\nAll seeded categories are currently referenced by events. None removed.");
      if (shouldDisconnect) await mongoose.disconnect();
      return { action: "remove", count: 0, applied: isApply, protectedCount: referencedCodes.size };
    }

    logger(`\nEligible for removal (${unreferencedCodes.length}): ${unreferencedCodes.join(", ")}`);

    if (isApply) {
      const result = await ActivityCategory.deleteMany({ categoryCode: { $in: unreferencedCodes } });
      logger(`Successfully removed ${result.deletedCount} unreferenced seeded activity categories.`);
      if (shouldDisconnect) await mongoose.disconnect();
      return { action: "remove", count: result.deletedCount, applied: true, protectedCount: referencedCodes.size };
    } else {
      logger(`Dry-run: Would delete ${unreferencedCodes.length} unreferenced seeded activity categories.`);
      if (shouldDisconnect) await mongoose.disconnect();
      return { action: "remove", count: unreferencedCodes.length, applied: false, protectedCount: referencedCodes.size };
    }
  }

  // 2. Seed / Upsert Mode (Verbose output showing every category, cap, and option with points)
  logger(`Preparing to seed ${SEED_ACTIVITY_CATEGORIES.length} activity categories from BMSCE guidelines:\n`);
  SEED_ACTIVITY_CATEGORIES.forEach((cat, idx) => {
    logger(`--------------------------------------------------------------------------------`);
    logger(`CATEGORY ${idx + 1}/${SEED_ACTIVITY_CATEGORIES.length}: [${cat.categoryCode}] ${cat.name}`);
    logger(`  - Group: ${cat.group}`);
    logger(`  - Degree Cap: ${cat.maxPointsPerCategory} pts`);
    logger(`  - Description: ${cat.description}`);
    logger(`  - Options (${cat.options.length}):`);
    cat.options.forEach((opt) => {
      logger(`      * [${opt.optionKey}] ${opt.name} => ${opt.points} pts`);
      logger(`        Source / Notes: ${opt.description}`);
    });
  });
  logger(`--------------------------------------------------------------------------------\n`);

  if (isApply) {
    const operations = SEED_ACTIVITY_CATEGORIES.map((cat) => ({
      updateOne: {
        filter: { categoryCode: cat.categoryCode },
        update: {
          $set: {
            name: cat.name,
            group: cat.group,
            maxPointsPerCategory: cat.maxPointsPerCategory,
            description: cat.description,
            options: cat.options,
            active: true,
          },
          $setOnInsert: {
            categoryCode: cat.categoryCode,
          },
        },
        upsert: true,
      },
    }));

    const result = await ActivityCategory.bulkWrite(operations);
    logger("Execution Result:");
    logger(`  - Upserted: ${result.upsertedCount}`);
    logger(`  - Matched: ${result.matchedCount}`);
    logger(`  - Modified: ${result.modifiedCount}`);

    const totalInDb = await ActivityCategory.countDocuments();
    logger(`Total categories in database: ${totalInDb}`);

    if (shouldDisconnect) await mongoose.disconnect();
    return {
      action: "seed",
      count: SEED_ACTIVITY_CATEGORIES.length,
      categories: SEED_ACTIVITY_CATEGORIES,
      applied: true,
      upsertedCount: result.upsertedCount,
      matchedCount: result.matchedCount,
    };
  } else {
    logger("Dry-run complete. Run with '--apply' to persist these categories.");
    if (shouldDisconnect) await mongoose.disconnect();
    return { action: "seed", count: SEED_ACTIVITY_CATEGORIES.length, categories: SEED_ACTIVITY_CATEGORIES, applied: false };
  }
}

export { runSeedActivityCategories as seedActivityCategories };

// Allow direct CLI execution
if (process.argv[1]?.endsWith("seedActivityCategories.js")) {
  const isApply = process.argv.includes("--apply");
  const isRemove = process.argv.includes("--remove");

  runSeedActivityCategories({ isApply, isRemove })
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("\n[Seed Activity Categories Error]:", err.message);
      process.exit(1);
    });
}
