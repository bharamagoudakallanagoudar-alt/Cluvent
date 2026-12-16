import express from "express";
import { POLICY_VERSION } from "../constants/legalPolicy.js";

const router = express.Router();

router.get("/policy", (_req, res) => {
  res.status(200).json({ success: true, data: { policyVersion: POLICY_VERSION } });
});

export default router;
