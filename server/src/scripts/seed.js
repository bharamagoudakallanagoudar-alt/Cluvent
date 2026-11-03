import "dotenv/config";
import mongoose from "mongoose";
import bcrypt from "bcrypt";
import User from "../models/User.js";
import Club from "../models/Club.js";
import Venue from "../models/Venue.js";

/**
 * Executes the database seed.
 * Can be run standalone or invoked programmatically with options.
 *
 * @param {Object} options
 * @param {boolean} [options.log=true] Whether to log output to console
 * @param {string} [options.mongoUri] MongoDB URI to connect to (defaults to process.env.MONGO_URI)
 * @returns {Promise<Object>} Summary of created vs existing records
 */
export async function runSeed({ log = true, mongoUri = null } = {}) {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to run seed script in production environment!");
  }

  const domain = process.env.ALLOWED_EMAIL_DOMAIN;
  if (!domain) {
    throw new Error("ALLOWED_EMAIL_DOMAIN environment variable is required.");
  }

  const seedPassword = process.env.SEED_PASSWORD;
  if (!seedPassword) {
    throw new Error("SEED_PASSWORD environment variable is required.");
  }

  const connectionUri = mongoUri || process.env.MONGO_URI;
  if (!connectionUri) {
    throw new Error("MongoDB connection URI is required.");
  }

  const shouldDisconnect = mongoose.connection.readyState === 0;
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(connectionUri);
  }

  const summary = {
    venues: { created: 0, existed: 0 },
    clubs: { created: 0, existed: 0 },
    admin: { created: 0, existed: 0 },
    clubLeads: { created: 0, existed: 0 },
    students: { created: 0, existed: 0 },
    totals: { users: 0, venues: 0, clubs: 0 },
  };

  const saltRounds = 10;
  const passwordHash = await bcrypt.hash(seedPassword, saltRounds);

  // 1. Seed Venues
  const venueDefs = [
    { name: "Dr. B.S. Narayan Memorial Hall", capacity: 1000, active: true },
    { name: "Indoor Sports Complex", capacity: 1200, active: true },
    { name: "Library Seminar Hall", capacity: 250, active: true },
    { name: "Platinum Jubilee Block Hall", capacity: 300, active: true },
    { name: "Mechanical Seminar Hall", capacity: 150, active: true },
  ];

  for (const v of venueDefs) {
    const existing = await Venue.findOne({ name: v.name });
    if (existing) {
      await Venue.updateOne({ name: v.name }, { $set: { capacity: v.capacity, active: v.active } });
      summary.venues.existed++;
    } else {
      await Venue.create(v);
      summary.venues.created++;
    }
  }

  // 2. Seed Clubs
  const clubDefs = [
    {
      name: "Protocol Club",
      description: "Official Computer Science & Engineering Club",
      logo: "https://images.unsplash.com/photo-1517694712202-14dd9538aa97?w=300",
    },
    {
      name: "Rotaract Club of BMSCE",
      description: "Youth wing of Rotary driving social impact and leadership",
      logo: "https://images.unsplash.com/photo-1529156069898-49953e39b3ac?w=300",
    },
    {
      name: "IEEE BMSCE Student Branch",
      description: "Advancing technology for humanity through technical workshops",
      logo: "https://images.unsplash.com/photo-1531482615713-2afd69097998?w=300",
    },
    {
      name: "Pentagram",
      description: "Mathematical society fostering analytical thinking and problem-solving",
      logo: "https://images.unsplash.com/photo-1509228468518-180dd4864904?w=300",
    },
    {
      name: "Ninaad",
      description: "Indian music and cultural society of BMSCE",
      logo: "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=300",
    },
  ];

  const seededClubs = new Map();
  for (const c of clubDefs) {
    const existing = await Club.findOne({ name: c.name });
    if (existing) {
      await Club.updateOne({ name: c.name }, { $set: { description: c.description, logo: c.logo } });
      seededClubs.set(c.name, existing);
      summary.clubs.existed++;
    } else {
      const created = await Club.create(c);
      seededClubs.set(c.name, created);
      summary.clubs.created++;
    }
  }

  // Helper for upserting user with $setOnInsert for passwordHash
  const upsertUser = async (userData) => {
    const existing = await User.findOne({ email: userData.email });
    if (existing) {
      const updateData = { ...userData };
      delete updateData.passwordHash; // Protect existing password hash
      delete updateData.email;
      await User.updateOne({ email: userData.email }, { $set: updateData });
      return { user: existing, existed: true };
    } else {
      const created = await User.create(userData);
      return { user: created, existed: false };
    }
  };

  // 3. Seed Admin
  const adminEmail = `admin@${domain}`;
  const adminData = {
    name: "BMSCE Admin",
    email: adminEmail,
    passwordHash,
    role: "admin",
    branch: "ADMIN",
    year: null,
    rollNo: null,
    clubId: null,
    accountStatus: "active",
    skillsEarned: new Map(),
    pointsTotal: 0,
  };
  const { user: adminUser, existed: adminExisted } = await upsertUser(adminData);
  if (adminExisted) summary.admin.existed++;
  else summary.admin.created++;

  // 4. Seed 2 Approved Club Leads (Linked to Clubs)
  const protocolClub = seededClubs.get("Protocol Club") || (await Club.findOne({ name: "Protocol Club" }));
  const rotaractClub =
    seededClubs.get("Rotaract Club of BMSCE") || (await Club.findOne({ name: "Rotaract Club of BMSCE" }));

  const clubLeadDefs = [
    {
      name: "Rohan Kulkarni",
      email: `lead.protocol@${domain}`,
      passwordHash,
      role: "club_lead",
      branch: "CSE",
      year: 3,
      rollNo: "1BM22CS089",
      clubId: protocolClub ? protocolClub._id : null,
      accountStatus: "active",
      approvedBy: adminUser._id,
      approvedAt: new Date(),
      skillsEarned: new Map(),
      pointsTotal: 0,
      clubTargetName: "Protocol Club",
    },
    {
      name: "Ananya Deshmukh",
      email: `lead.rotaract@${domain}`,
      passwordHash,
      role: "club_lead",
      branch: "ISE",
      year: 3,
      rollNo: "1BM22IS045",
      clubId: rotaractClub ? rotaractClub._id : null,
      accountStatus: "active",
      approvedBy: adminUser._id,
      approvedAt: new Date(),
      skillsEarned: new Map(),
      pointsTotal: 0,
      clubTargetName: "Rotaract Club of BMSCE",
    },
  ];

  for (const lead of clubLeadDefs) {
    const targetClubName = lead.clubTargetName;
    delete lead.clubTargetName;

    const { user: leadUser, existed: leadExisted } = await upsertUser(lead);
    if (leadExisted) summary.clubLeads.existed++;
    else summary.clubLeads.created++;

    // Bidirectional link: Update club.leadId
    if (targetClubName && leadUser) {
      await Club.updateOne({ name: targetClubName }, { $set: { leadId: leadUser._id } });
    }
  }

  // 5. Seed 10 Demo Students
  const studentDefs = [
    { name: "Aarav Sharma", email: `aarav.sharma@${domain}`, branch: "CSE", year: 2, rollNo: "1BM23CS001" },
    { name: "Priya Rao", email: `priya.rao@${domain}`, branch: "ISE", year: 2, rollNo: "1BM23IS015" },
    { name: "Karthik Nayak", email: `karthik.nayak@${domain}`, branch: "ECE", year: 3, rollNo: "1BM22EC042" },
    { name: "Sneha Patil", email: `sneha.patil@${domain}`, branch: "AIML", year: 1, rollNo: "1BM24AI010" },
    { name: "Rahul Bhat", email: `rahul.bhat@${domain}`, branch: "MECH", year: 4, rollNo: "1BM21ME078" },
    { name: "Divya Gowda", email: `divya.gowda@${domain}`, branch: "CSE", year: 3, rollNo: "1BM22CS034" },
    { name: "Vikram Hegde", email: `vikram.hegde@${domain}`, branch: "CIVIL", year: 2, rollNo: "1BM23CV022" },
    { name: "Pooja Joshi", email: `pooja.joshi@${domain}`, branch: "EEE", year: 3, rollNo: "1BM22EE051" },
    { name: "Nihal Shetty", email: `nihal.shetty@${domain}`, branch: "Biotech", year: 1, rollNo: "1BM24BT008" },
    { name: "Tanvi Kulkarni", email: `tanvi.kulkarni@${domain}`, branch: "ISE", year: 4, rollNo: "1BM21IS092" },
  ];

  for (const s of studentDefs) {
    const studentData = {
      name: s.name,
      email: s.email,
      passwordHash,
      role: "student",
      branch: s.branch,
      year: s.year,
      rollNo: s.rollNo,
      clubId: null,
      accountStatus: "active",
      skillsEarned: new Map(),
      pointsTotal: 0,
    };

    const { existed } = await upsertUser(studentData);
    if (existed) summary.students.existed++;
    else summary.students.created++;
  }

  // Count totals in database
  summary.totals.users = await User.countDocuments();
  summary.totals.venues = await Venue.countDocuments();
  summary.totals.clubs = await Club.countDocuments();

  const totalUsersCreated = summary.admin.created + summary.clubLeads.created + summary.students.created;
  const totalUsersExisted = summary.admin.existed + summary.clubLeads.existed + summary.students.existed;

  const emails = {
    admin: adminEmail,
    clubLeads: clubLeadDefs.map((l) => l.email),
    students: studentDefs.map((s) => s.email),
  };

  if (log) {
    console.log("\n==========================================");
    console.log("🌱  CLUVENT DATABASE SEED SUMMARY");
    console.log("==========================================");
    console.log(
      `🏛️  Venues:      ${summary.venues.created} created | ${summary.venues.existed} existed (Total: ${summary.totals.venues})`
    );
    console.log(
      `🎭 Clubs:       ${summary.clubs.created} created | ${summary.clubs.existed} existed (Total: ${summary.totals.clubs})`
    );
    console.log(
      `👤 Users:       ${totalUsersCreated} created | ${totalUsersExisted} existed (Total: ${summary.totals.users})`
    );
    console.log(`   - Admin:      ${summary.admin.created} created | ${summary.admin.existed} existed`);
    console.log(`   - Club Leads: ${summary.clubLeads.created} created | ${summary.clubLeads.existed} existed`);
    console.log(`   - Students:   ${summary.students.created} created | ${summary.students.existed} existed`);
    console.log("------------------------------------------");
    console.log("📋 Demo Login Accounts (Domain: @" + domain + "):");
    console.log(`   Admin:       ${adminEmail}`);
    console.log(`   Club Leads:  ${emails.clubLeads.join(", ")}`);
    console.log(`   Students:    ${emails.students.slice(0, 3).join(", ")}... (+7 more)`);
    console.log("   Password:    [Defined in SEED_PASSWORD]");
    console.log("==========================================\n");
  }

  if (shouldDisconnect) {
    await mongoose.disconnect();
  }

  return { summary, emails };
}

// Standalone CLI execution
const isMain = process.argv[1] && process.argv[1].endsWith("seed.js");
if (isMain) {
  runSeed()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("❌ Seed failed:", err.message);
      process.exit(1);
    });
}

