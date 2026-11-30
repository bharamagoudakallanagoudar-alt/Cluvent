import crypto from "crypto";
import mongoose from "mongoose";
import User from "../models/User.js";
import Event from "../models/Event.js";
import Registration from "../models/Registration.js";

export const ACTIVE_REGISTRATION_STATUSES = ["registered", "waitlisted", "offered"];
const PENDING_RESERVATION_GRACE_MS = 60 * 1000;

export function getMaxActiveRegistrations() {
  const configured = Number(process.env.MAX_ACTIVE_REGISTRATIONS);
  return Number.isInteger(configured) && configured > 0 ? configured : 10;
}

function legacyToken(registrationId) {
  return `legacy:${registrationId.toString()}`;
}

async function loadRealReservations(userId, now) {
  const userObjectId = new mongoose.Types.ObjectId(userId);
  return Registration.aggregate([
    {
      $match: {
        userId: userObjectId,
        status: { $in: ACTIVE_REGISTRATION_STATUSES },
      },
    },
    {
      $lookup: {
        from: Event.collection.name,
        localField: "eventId",
        foreignField: "_id",
        as: "event",
      },
    },
    { $unwind: "$event" },
    {
      $match: {
        "event.endTime": { $gt: now },
        "event.status": { $ne: "cancelled" },
        "event.archived": { $ne: true },
      },
    },
    {
      $project: {
        _id: 0,
        token: {
          $ifNull: ["$quotaToken", { $concat: ["legacy:", { $toString: "$_id" }] }],
        },
        registrationId: "$_id",
        eventId: 1,
        endTime: "$event.endTime",
        createdAt: "$createdAt",
      },
    },
  ]);
}

async function ensureQuotaInitialized(userId, now) {
  if (await User.exists({ _id: userId, registrationQuotaInitialized: true })) return;
  const entries = await loadRealReservations(userId, now);
  await User.updateOne(
    { _id: userId, registrationQuotaInitialized: { $ne: true } },
    {
      $set: {
        registrationQuotaReservations: entries,
        registrationQuotaInitialized: true,
      },
      $inc: { registrationQuotaVersion: 1 },
    }
  );
}

async function reconcileReservations(userId, now) {
  const [user, realEntries] = await Promise.all([
    User.findById(userId).select(
      "+registrationQuotaReservations +registrationQuotaVersion"
    ),
    loadRealReservations(userId, now),
  ]);

  if (!user) return false;

  const realTokens = new Set(realEntries.map((entry) => entry.token));
  const pendingCutoff = now.getTime() - PENDING_RESERVATION_GRACE_MS;
  const freshPending = (user.registrationQuotaReservations || []).filter((entry) => {
    if (entry.registrationId || realTokens.has(entry.token)) return false;
    if (!entry.createdAt || new Date(entry.createdAt).getTime() < pendingCutoff) return false;
    return new Date(entry.endTime).getTime() > now.getTime();
  });

  const reservations = [...realEntries, ...freshPending];
  const version = user.registrationQuotaVersion || 0;
  const result = await User.updateOne(
    { _id: userId, registrationQuotaVersion: version },
    {
      $set: { registrationQuotaReservations: reservations },
      $inc: { registrationQuotaVersion: 1 },
    }
  );

  return result.modifiedCount === 1;
}

async function hasActiveRegistration(userId, eventId) {
  return Boolean(
    await Registration.exists({
      userId,
      eventId,
      status: { $in: ACTIVE_REGISTRATION_STATUSES },
    })
  );
}

export async function reserveActiveRegistration({ userId, eventId, endTime }) {
  const now = new Date();
  const token = crypto.randomUUID();
  const eventObjectId = new mongoose.Types.ObjectId(eventId);
  const eventEndTime = new Date(endTime);
  const limit = getMaxActiveRegistrations();
  await ensureQuotaInitialized(userId, now);

  const activeReservations = {
    $filter: {
      input: { $ifNull: ["$registrationQuotaReservations", []] },
      as: "reservation",
      cond: { $gt: ["$$reservation.endTime", now] },
    },
  };

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const reserved = await User.findOneAndUpdate(
      {
        _id: userId,
        registrationQuotaInitialized: true,
        $expr: { $lt: [{ $size: activeReservations }, limit] },
      },
      [
        {
          $set: {
            registrationQuotaReservations: {
              $concatArrays: [
                activeReservations,
                [
                  {
                    token,
                    registrationId: null,
                    eventId: eventObjectId,
                    endTime: eventEndTime,
                    createdAt: now,
                  },
                ],
              ],
            },
            registrationQuotaVersion: {
              $add: [{ $ifNull: ["$registrationQuotaVersion", 0] }, 1],
            },
          },
        },
      ],
      { new: true, select: "_id" }
    );

    if (reserved) return { status: "reserved", token };
    if (await hasActiveRegistration(userId, eventId)) return { status: "duplicate" };
    if (attempt === 0) await reconcileReservations(userId, now);
  }

  if (await hasActiveRegistration(userId, eventId)) return { status: "duplicate" };
  return { status: "limit", limit };
}

export async function releaseReservation(userId, token) {
  if (!userId || !token) return;
  await User.updateOne(
    { _id: userId },
    {
      $pull: { registrationQuotaReservations: { token } },
      $inc: { registrationQuotaVersion: 1 },
    }
  );
}

export async function releaseRegistrationReservation(registration) {
  if (!registration?.userId || !registration?._id) return;
  const token = registration.quotaToken || legacyToken(registration._id);
  await releaseReservation(registration.userId, token);
}

export async function releaseEventReservations(eventId) {
  if (!eventId) return;
  await User.updateMany(
    { "registrationQuotaReservations.eventId": eventId },
    {
      $pull: { registrationQuotaReservations: { eventId } },
      $inc: { registrationQuotaVersion: 1 },
    }
  );
}
