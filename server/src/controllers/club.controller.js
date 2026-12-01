import mongoose from "mongoose";
import Club from "../models/Club.js";
import Event from "../models/Event.js";
import Registration from "../models/Registration.js";

/**
 * GET /api/club/summary
 * Club Lead only: aggregated event counts by status, upcoming active registrations,
 * and attendance rate across ended approved events.
 *
 * Returns zeros cleanly when req.user.clubId is null/unassigned.
 */
export const getClubSummary = async (req, res, next) => {
  try {
    const emptySummary = {
      club: null,
      countsByStatus: {
        pending: 0,
        approved: 0,
        rejected: 0,
        cancelled: 0,
        completed: 0,
        draft: 0,
      },
      upcomingRegistrations: 0,
      attendanceRate: 0,
    };

    const rawClubId = req.user?.clubId;
    if (!rawClubId || !mongoose.Types.ObjectId.isValid(rawClubId)) {
      return res.status(200).json({ success: true, data: emptySummary });
    }

    const clubId = new mongoose.Types.ObjectId(rawClubId.toString());
    const clubDoc = await Club.findById(clubId).select("name description logo").lean();

    if (!clubDoc) {
      return res.status(200).json({ success: true, data: emptySummary });
    }

    // Include archived events so soft-deleted cancelled events are counted
    const clubEvents = await Event.find({ clubId })
      .setOptions({ includeArchived: true })
      .select("status archived startTime endTime")
      .lean();

    const countsByStatus = {
      pending: 0,
      approved: 0,
      rejected: 0,
      cancelled: 0,
      completed: 0,
      draft: 0,
    };

    const now = new Date();
    const upcomingApprovedIds = [];
    const endedApprovedIds = [];

    for (const ev of clubEvents) {
      if (ev.status === "cancelled") {
        countsByStatus.cancelled += 1;
      } else if (!ev.archived && Object.prototype.hasOwnProperty.call(countsByStatus, ev.status)) {
        countsByStatus[ev.status] += 1;
      }

      if (ev.status === "approved" && !ev.archived) {
        if (new Date(ev.endTime) > now) {
          upcomingApprovedIds.push(ev._id);
        } else {
          endedApprovedIds.push(ev._id);
        }
      }
    }

    const upcomingRegistrations =
      upcomingApprovedIds.length > 0
        ? await Registration.countDocuments({
            eventId: { $in: upcomingApprovedIds },
            status: "registered",
          })
        : 0;

    // Attendance rate = attended registrations / registered+attended-eligible registrations
    // counting ONLY this club's approved events that have already ended.
    let attendanceRate = 0;
    if (endedApprovedIds.length > 0) {
      const [eligibleCount, attendedCount] = await Promise.all([
        Registration.countDocuments({
          eventId: { $in: endedApprovedIds },
          status: "registered",
        }),
        Registration.countDocuments({
          eventId: { $in: endedApprovedIds },
          status: "registered",
          attended: true,
        }),
      ]);
      attendanceRate = eligibleCount > 0 ? Math.round((attendedCount / eligibleCount) * 100) : 0;
    }

    return res.status(200).json({
      success: true,
      data: {
        club: {
          id: clubDoc._id.toString(),
          name: clubDoc.name,
          description: clubDoc.description || "",
          logo: clubDoc.logo || "",
        },
        countsByStatus,
        upcomingRegistrations,
        attendanceRate,
      },
    });
  } catch (error) {
    next(error);
  }
};
