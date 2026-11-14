/**
 * client/src/mock/sampleData.js
 * 
 * NOTICE: All objects in this file are clearly marked SAMPLE data for UI foundation (T12).
 * Real dynamic data will be populated from backend endpoints as respective tasks are reached.
 */

export const SAMPLE_FALLBACK_EVENTS = [
  {
    _id: "sample-ev-1",
    title: "Hack Night 2026",
    clubName: "Protocol Club",
    category: "Hackathon",
    venueName: "Dr. B.S. Narayan Memorial Hall",
    startTime: "2026-11-14T04:00:00.000Z", // 09:30 AM IST
    endTime: "2026-11-14T11:30:00.000Z", // 05:00 PM IST
    seatLimit: 100,
    registeredCount: 62,
    activityPoints: 40,
    skillsTagged: ["Web Development", "System Design", "Teamwork"],
    description:
      "An intensive campus hackathon with a faculty jury. Teams tackle real campus problems to design, build, and pitch functional prototypes.",
    isSample: true,
  },
  {
    _id: "sample-ev-2",
    title: "Git and GitHub for Beginners",
    clubName: "Protocol Club",
    category: "Workshop",
    venueName: "Mechanical Seminar Hall",
    startTime: "2026-11-28T04:30:00.000Z", // 10:00 AM IST
    endTime: "2026-11-28T07:30:00.000Z", // 01:00 PM IST
    seatLimit: 150,
    registeredCount: 0,
    activityPoints: 25,
    skillsTagged: ["Git", "Version Control", "Open Source"],
    description:
      "Hands-on workshop covering version control fundamentals, branches, pull requests, resolving merge conflicts, and open-source contribution.",
    isSample: true,
  },
  {
    _id: "sample-ev-3",
    title: "Intro to Embedded Systems",
    clubName: "IEEE BMSCE Student Branch",
    category: "Technical",
    venueName: "Library Seminar Hall",
    startTime: "2026-11-16T08:30:00.000Z", // 02:00 PM IST
    endTime: "2026-11-16T11:30:00.000Z", // 05:00 PM IST
    seatLimit: 60,
    registeredCount: 48,
    activityPoints: 30,
    skillsTagged: ["Microcontrollers", "C/C++", "Circuit Design"],
    description:
      "Practical introduction to embedded microcontrollers, sensor interfacing, and hardware prototyping with live development boards.",
    isSample: true,
  },
  {
    _id: "sample-ev-4",
    title: "Public Speaking & Debate Clinic",
    clubName: "Rotaract Club of BMSCE",
    category: "Cultural",
    venueName: "Library Seminar Hall",
    startTime: "2026-11-26T09:30:00.000Z", // 03:00 PM IST
    endTime: "2026-11-26T12:00:00.000Z", // 05:30 PM IST
    seatLimit: 50,
    registeredCount: 22,
    activityPoints: 15,
    skillsTagged: ["Public Speaking", "Rhetoric", "Leadership"],
    description:
      "Structured communication workshop designed to overcome stage anxiety, refine posture, and master impromptu pitch delivery.",
    isSample: true,
  },
];

export const SAMPLE_CLUBS = [
  {
    id: "sample-club-1",
    name: "Protocol Club",
    category: "Computer Science & Engineering",
    description: "Official computer science club focusing on algorithms, development, open-source projects, and technical hackathons.",
    lead: "Rohan Kulkarni",
    isSample: true,
  },
  {
    id: "sample-club-2",
    name: "IEEE BMSCE Student Branch",
    category: "Technical & Research",
    description: "Professional student branch organizing national symposiums, technical papers, and robotics workshops.",
    lead: "Ananya Deshmukh",
    isSample: true,
  },
  {
    id: "sample-club-3",
    name: "Rotaract Club of BMSCE",
    category: "Social & Leadership",
    description: "Youth wing dedicated to leadership development, community service, campus blood drives, and youth empowerment.",
    lead: "Priya Rao",
    isSample: true,
  },
  {
    id: "sample-club-4",
    name: "Pentagram",
    category: "Mathematics & Analytics",
    description: "The mathematical society of BMSCE, hosting analytical quiz bowls, Olympiad training, and puzzle tournaments.",
    lead: "Karthik Nayak",
    isSample: true,
  },
];

export const SAMPLE_NEWS = [
  {
    id: "sample-news-1",
    title: "Hack Night 2026 Problem Statements Released",
    club: "Protocol Club",
    date: "12 Nov 2026",
    summary:
      "Participating teams may review the three problem domains (Campus Mobility, Decentralized Academic Records, and Resource Optimization) ahead of orientation.",
    commentsCount: 6,
    isSample: true,
  },
  {
    id: "sample-news-2",
    title: "Venue Booking Guidelines for Even Semester",
    club: "Faculty Administration",
    date: "10 Nov 2026",
    summary:
      "All club event proposals must be submitted at least 7 days prior to proposed dates. Venue availability checks are verified for every booking.",
    commentsCount: 0,
    isSample: true,
  },
  {
    id: "sample-news-3",
    title: "Embedded Systems Lab Relocated to Library Hall",
    club: "IEEE BMSCE Student Branch",
    date: "08 Nov 2026",
    summary:
      "Registered students for the STM32 microcontroller clinic are notified that the session will convene in the Library Seminar Hall.",
    commentsCount: 2,
    isSample: true,
  },
];

export const SAMPLE_SAMPLE_QUERIES = [
  {
    id: "sample-q1",
    author: "Shreya H. (3rd Year CSE)",
    text: "Can students from different engineering branches form a single hackathon team?",
    reply: "Yes, cross-branch and cross-year teams of up to 4 students are permitted.",
    time: "2 hours ago",
    isSample: true,
  },
  {
    id: "sample-q2",
    author: "Aditya K. (2nd Year ISE)",
    text: "Will college Wi-Fi credentials be issued for personal development laptops?",
    reply: "Temporary high-speed credentials will be provisioned at the entrance registration desk.",
    time: "Yesterday",
    isSample: true,
  },
];

