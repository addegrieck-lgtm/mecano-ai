import { handleUnlock } from "../server/core.js";
import { nodeHandler } from "../server/vercel.js";

export default nodeHandler(handleUnlock);
