import "dotenv/config";
import mongoose from "mongoose";
import ActivityCategory from "../models/ActivityCategory.js";
import Event from "../models/Event.js";

/**
 * Activity Categories seeded from BMSCE AICTE Guidelines (docs/reference/Activity_points_list.pdf).
 *
 * NOTE ON VERIFY FLAGS:
 * [VERIFY 1] NSS_AND_CLUBS: Grouped under 'ngo_volunteering' per Clauses 1 & 13 (max 40 pts).
 * [VERIFY 2] HEALTH_WELLBEING: Walkathon values (2 pts single walkathon vs 20 pts 10-day).
 * [VERIFY 3] FEST_CLUB_COORDINATOR: Whether PHASESHIFT specifically awards club coordinators 18 pts.
 */
export const SEED_ACTIVITY_CATEGORIES = [
  {
    name: "Technical and Cultural Fests (PHASESHIFT & UTSAV)",
    categoryCode: "COLLEGE_FESTS",
    group: "college_events",
    maxPointsPerCategory: 20,
    description: "College-level technical and cultural fests like PHASESHIFT and UTSAV (Table 3, Page 4).",
    options: [
      { optionKey: "CORE_COMMITTEE", name: "Core committee", points: 20, description: "Core fest leadership" },
      { optionKey: "SENIOR_COORDINATOR", name: "Senior coordinator", points: 18, description: "Senior coordinator role" },
      { optionKey: "JUNIOR_EVENT_COORDINATOR", name: "Junior coordinators / Event coordinators", points: 14, description: "Event coordinator role" },
      { optionKey: "EVENT_VOLUNTEER", name: "Volunteers / Event volunteers", points: 10, description: "Event volunteer role" },
      { optionKey: "FEST_CLUB_COORDINATOR", name: "Club coordinator [VERIFY 3]", points: 18, description: "Club coordinator role in fest" },
    ],
  },
  {
    name: "NSS and Other Club Activities",
    categoryCode: "NSS_AND_CLUBS",
    group: "ngo_volunteering", // [VERIFY 1: Clause 1 & 13 group NSS with social clubs and NGOs]
    maxPointsPerCategory: 20,
    description: "NSS, NCC, and recognized social club activities including blood donation and drives (Table 1, Page 4).",
    options: [
      { optionKey: "BLOOD_DONATION_SEM", name: "Blood Donation (Once in a semester)", points: 10, description: "Single blood donation" },
      { optionKey: "BLOOD_DONATION_ANNUAL", name: "Blood Donation (More than once a year)", points: 20, description: "Repeated blood donation" },
      { optionKey: "BOOK_DRIVE_COORD_MULTI", name: "Book Collection Drive Coordinator (4+ per year)", points: 20, description: "Active book drive coordinator" },
      { optionKey: "BOOK_DRIVE_COORD_SINGLE", name: "Book Collection Drive Coordinator", points: 5, description: "Single book drive coordinator" },
      { optionKey: "INDEC_ACTIVITY", name: "INDEC Activity (Once in a year)", points: 20, description: "Industrial Engineering Club activity" },
    ],
  },
  {
    name: "Club Coordination & Event Organization",
    categoryCode: "CLUB_COORDINATOR",
    group: "college_events",
    maxPointsPerCategory: 20,
    description: "Student coordinator organizing at least 10 events (Clause 8, Page 3).",
    options: [
      { optionKey: "MAIN_COORDINATOR", name: "Main coordinator", points: 20, description: "Main coordinator organizing >= 10 events" },
      { optionKey: "COORDINATOR", name: "Coordinator", points: 10, description: "Coordinator organizing >= 10 events" },
    ],
  },
  {
    name: "Technical Activities, Paper Presentations & Hackathons",
    categoryCode: "TECHNICAL_ACTIVITIES",
    group: "college_events",
    maxPointsPerCategory: 20,
    description: "Technical paper presentations, workshops, and hackathons (Table 2, Page 4).",
    options: [
      { optionKey: "TECH_NATIONAL_FIRST_PRIZE", name: "National Level - 1st Prize", points: 20, description: "First prize at national level" },
      { optionKey: "TECH_NATIONAL_SECOND_PRIZE", name: "National Level - 2nd Prize", points: 15, description: "Second prize at national level" },
      { optionKey: "TECH_NATIONAL_PARTICIPATION", name: "National Level - Participation", points: 10, description: "Participation at national level" },
      { optionKey: "TECH_STATE_FIRST_PRIZE", name: "State Level - 1st Prize", points: 15, description: "First prize at state level" },
      { optionKey: "TECH_STATE_SECOND_PRIZE", name: "State Level - 2nd Prize", points: 10, description: "Second prize at state level" },
      { optionKey: "TECH_STATE_PARTICIPATION", name: "State Level - Participation", points: 6, description: "Participation at state level" },
    ],
  },
  {
    name: "Sports, Games & Athletics",
    categoryCode: "SPORTS",
    group: "college_events",
    maxPointsPerCategory: 20,
    description: "Inter-collegiate and state sports competitions (Table 4, Page 5).",
    options: [
      { optionKey: "SPORTS_VTU_FIRST_PRIZE", name: "VTU / Inter-University - 1st Prize", points: 20, description: "Gold / 1st in VTU sports" },
      { optionKey: "SPORTS_VTU_SECOND_PRIZE", name: "VTU / Inter-University - 2nd Prize", points: 16, description: "Silver / 2nd in VTU sports" },
      { optionKey: "SPORTS_VTU_PARTICIPATION", name: "VTU / Inter-University - Participation", points: 10, description: "Participation in VTU sports" },
      { optionKey: "SPORTS_COLLEGE_WINNER", name: "Inter-Department / College - 1st Prize", points: 10, description: "1st in college level sports" },
      { optionKey: "SPORTS_COLLEGE_PARTICIPATION", name: "Inter-Department / College - Participation", points: 5, description: "College level sports participation" },
    ],
  },
  {
    name: "Cultural, Music & Literary Activities",
    categoryCode: "CULTURAL_ACTIVITIES",
    group: "college_events",
    maxPointsPerCategory: 20,
    description: "Cultural fests, debate, music, and theatre competitions (Table 5, Page 5).",
    options: [
      { optionKey: "CULTURAL_INTERCOLLEGE_WINNER", name: "Inter-Collegiate - 1st Prize", points: 20, description: "1st prize at inter-collegiate level" },
      { optionKey: "CULTURAL_INTERCOLLEGE_RUNNER", name: "Inter-Collegiate - 2nd Prize", points: 15, description: "2nd prize at inter-collegiate level" },
      { optionKey: "CULTURAL_INTERCOLLEGE_PARTICIPATION", name: "Inter-Collegiate - Participation", points: 8, description: "Participation at inter-collegiate level" },
      { optionKey: "CULTURAL_INTRACOLLEGE_WINNER", name: "Intra-College - 1st Prize", points: 10, description: "1st prize intra-college" },
      { optionKey: "CULTURAL_INTRACOLLEGE_PARTICIPATION", name: "Intra-College - Participation", points: 5, description: "Intra-college participation" },
    ],
  },
  {
    name: "Health, Yoga & Well-being",
    categoryCode: "HEALTH_WELLBEING",
    group: "ngo_volunteering",
    maxPointsPerCategory: 20,
    description: "Health awareness, Yoga camp, and walkathon participation (Table 6, Page 6).",
    options: [
      { optionKey: "YOGA_CAMP_10DAY", name: "Yoga 10-day Camp Completion", points: 20, description: "Completed certified 10-day yoga program" },
      { optionKey: "YOGA_PARTICIPATION", name: "Yoga Day Participation", points: 5, description: "Single yoga event participation" },
      { optionKey: "WALKATHON_10DAY", name: "Walkathon (10-day active participation) [VERIFY 2]", points: 20, description: "10-day health walkathon" },
      { optionKey: "WALKATHON_SINGLE", name: "Walkathon Single Event [VERIFY 2]", points: 2, description: "Single walkathon event" },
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

  logger("====================================================");
  logger(`ACTION: ${isRemove ? "REMOVE" : "SEED"} ACTIVITY CATEGORIES (${isApply ? "LIVE EXECUTION" : "DRY-RUN"})`);
  if (!isApply) {
    logger("Mode: DRY-RUN (Preview only - no changes will be made).");
    logger("Pass '--apply' to persist changes to the database.");
  }
  logger("====================================================");

  // 1. Remove Mode
  if (isRemove) {
    const codes = SEED_ACTIVITY_CATEGORIES.map((c) => c.categoryCode);
    const existing = await ActivityCategory.find({ categoryCode: { $in: codes } });
    logger(`Found ${existing.length} system activity categories eligible for removal.`);

    if (existing.length === 0) {
      logger("No seeded categories found to remove.");
      if (shouldDisconnect) await mongoose.disconnect();
      return { action: "remove", count: 0, applied: isApply };
    }

    // Safety guard: Check if any event has snapshotted these categories
    const referencedEvents = await Event.countDocuments({
      "activityCategorySnapshot.categoryCode": { $in: codes },
    });

    if (referencedEvents > 0) {
      const errorMsg = `Refusing to remove seeded categories: ${referencedEvents} event(s) currently reference them.`;
      logger(`\n[ABORTED]: ${errorMsg}`);
      if (shouldDisconnect) await mongoose.disconnect();
      throw new Error(errorMsg);
    }

    if (isApply) {
      const result = await ActivityCategory.deleteMany({ categoryCode: { $in: codes } });
      logger(`Successfully removed ${result.deletedCount} activity categories.`);
      if (shouldDisconnect) await mongoose.disconnect();
      return { action: "remove", count: result.deletedCount, applied: true };
    } else {
      logger(`Dry-run: Would delete ${existing.length} activity categories.`);
      if (shouldDisconnect) await mongoose.disconnect();
      return { action: "remove", count: existing.length, applied: false };
    }
  }

  // 2. Seed / Upsert Mode
  logger(`Preparing to seed ${SEED_ACTIVITY_CATEGORIES.length} activity categories:`);
  SEED_ACTIVITY_CATEGORIES.forEach((cat, idx) => {
    logger(
      `  ${idx + 1}. [${cat.categoryCode}] ${cat.name} (${cat.group}, max ${cat.maxPointsPerCategory} pts, ${cat.options.length} options)`
    );
  });

  if (isApply) {
    const operations = SEED_ACTIVITY_CATEGORIES.map((cat) => ({
      updateOne: {
        filter: { categoryCode: cat.categoryCode },
        update: {
          $setOnInsert: {
            name: cat.name,
            categoryCode: cat.categoryCode,
            group: cat.group,
            maxPointsPerCategory: cat.maxPointsPerCategory,
            description: cat.description,
            options: cat.options,
            active: true,
          },
        },
        upsert: true,
      },
    }));

    const result = await ActivityCategory.bulkWrite(operations);
    logger("\nExecution Result:");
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
    logger("\nDry-run complete. Run with '--apply' to persist these categories.");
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
