import app from "./app.js";
import { connectDB } from "./config/db.js";
import { logServerError } from "./utils/logServerError.js";

const DEFAULT_PORT = process.env.PORT || 5000;

export async function startServer({
  connect = connectDB,
  listen = (port, onListening) => app.listen(port, onListening),
  port = DEFAULT_PORT,
  onListening = () => {
    console.log(`🚀 Cluvent Server running in ${process.env.NODE_ENV || "development"} mode on port ${port}`);
    console.log(`📍 Health check: http://localhost:${port}/api/health`);
  },
} = {}) {
  await connect();
  return listen(port, onListening);
}

export async function bootServer(options = {}) {
  const logger = options.logError || logServerError;
  const setExitCode = options.setExitCode || ((code) => {
    process.exitCode = code;
  });

  try {
    return await startServer(options);
  } catch (error) {
    logger("server.startup", error);
    setExitCode(1);
    return null;
  }
}
