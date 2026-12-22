import { handleDocSearch } from "../server/docs.js";
import { nodeHandler } from "../server/vercel.js";

export const config = { maxDuration: 30 };
export default nodeHandler(handleDocSearch);
