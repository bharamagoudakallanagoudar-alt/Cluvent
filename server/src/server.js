import "dotenv/config";
import app from "./app.js";
import { connectDB } from "./config/db.js";
import { getJwtSecret } from "./middleware/auth.js";
import { getAllowedEmailDomain } from "./controllers/auth.controller.js";

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  // Validate critical security environment variables at startup
  getJwtSecret();
  getAllowedEmailDomain();

  await connectDB();

  app.listen(PORT, () => {
    console.log(`🚀 Cluvent Server running in ${process.env.NODE_ENV || "development"} mode on port ${PORT}`);
    console.log(`📍 Health check: http://localhost:${PORT}/api/health`);
  });
};

startServer();

