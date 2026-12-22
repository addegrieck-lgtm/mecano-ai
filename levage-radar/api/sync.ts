import { handleSync } from "../server/core";
import { nodeHandler } from "../server/vercel";

export const config = { maxDuration: 30 };
export default nodeHandler(handleSync);
