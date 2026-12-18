import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import Club from "../models/Club.js";

describe("Club normalized name", () => {
  let mongod;
  let backfillClubNormalizedName;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(`${mongod.getUri()}club_name_test`);
    await Club.syncIndexes();
    const previousDotenvPath = process.env.DOTENV_CONFIG_PATH;
    process.env.DOTENV_CONFIG_PATH = "C:\\__cluvent_no_env_file__";
    ({ backfillClubNormalizedName } = await import("../scripts/backfillClubNormalizedName.js"));
    if (previousDotenvPath === undefined) delete process.env.DOTENV_CONFIG_PATH;
    else process.env.DOTENV_CONFIG_PATH = previousDotenvPath;
  }, 60000);

  afterAll(async () => {
    await mongoose.disconnect();
    await mongod?.stop();
  }, 30000);

  beforeEach(async () => {
    await Club.deleteMany({});
  });

  test("normalizes unicode, case and repeated whitespace on document save", async () => {
    const club = await Club.create({ name: "  Ｒｏｂｏｔｉｃｓ   CLUB  " });
    expect(club.normalizedName).toBe("robotics club");
  });

  test("keeps normalizedName in sync on query rename and insertMany", async () => {
    const [club] = await Club.insertMany([{ name: "  Design   Club " }]);
    expect(club.normalizedName).toBe("design club");
    await Club.updateOne({ _id: club._id }, { $set: { name: " MEDIA   CLUB " } });
    expect((await Club.findById(club._id)).normalizedName).toBe("media club");
  });

  test("partial unique index permits legacy missing names but blocks normalized duplicates", async () => {
    await Club.collection.insertOne({ name: "Legacy Club", leadId: null });
    await Club.create({ name: "Robotics Club" });
    await expect(Club.create({ name: " ROBOTICS   CLUB " })).rejects.toMatchObject({ code: 11000 });
  });

  test("backfill is dry-run by default and refuses apply on collisions", async () => {
    await Club.collection.insertMany([
      { name: "Existing Club", leadId: null },
      { name: "  EXISTING   CLUB ", leadId: null },
    ]);
    const preview = await backfillClubNormalizedName({ disconnect: false, log: false });
    expect(preview.applied).toBe(false);
    expect(preview.collisions).toBe(1);
    expect(await Club.countDocuments({ normalizedName: { $exists: true } })).toBe(0);
    const applied = await backfillClubNormalizedName({ apply: true, disconnect: false, log: false });
    expect(applied.refused).toBe(true);
    expect(await Club.countDocuments({ normalizedName: { $exists: true } })).toBe(0);
  });
});
