import { handleSession } from "../server/core";
import { nodeHandler } from "../server/vercel";

export default nodeHandler(handleSession);
