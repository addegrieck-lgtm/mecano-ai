import { handleHealth } from "../server/core";
import { nodeHandler } from "../server/vercel";

export default nodeHandler((_req, env, q) => handleHealth(env, q));
