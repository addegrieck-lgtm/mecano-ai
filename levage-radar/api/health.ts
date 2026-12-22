import { handleHealth } from "../server/core.js";
import { nodeHandler } from "../server/vercel.js";

export default nodeHandler((_req, env, q) => handleHealth(env, q));
