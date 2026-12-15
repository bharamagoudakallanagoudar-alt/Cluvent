import "dotenv/config";
import { bootServer } from "./startup.js";
import { getJwtSecret } from "./middleware/auth.js";
import { getAllowedEmailDomain } from "./controllers/auth.controller.js";

// Validate required configuration before attempting the database connection.
getJwtSecret();
getAllowedEmailDomain();

bootServer();
