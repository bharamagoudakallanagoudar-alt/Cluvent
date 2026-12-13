import { mergeConfig } from "vite";
import baseConfig from "./vite.config.js";

export default mergeConfig(baseConfig, {
  envDir: false,
  server: {
    host: "127.0.0.1",
    port: 5174,
    strictPort: true,
  },
});
