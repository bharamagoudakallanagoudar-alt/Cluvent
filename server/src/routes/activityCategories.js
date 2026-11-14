import express from "express";
import { getActivityCategories } from "../controllers/points.controller.js";

const router = express.Router();

// Public / authenticated GET to browse active categories for event creation forms
router.get("/", getActivityCategories);

export default router;

