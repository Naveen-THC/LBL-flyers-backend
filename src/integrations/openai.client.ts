
import OpenAI from "openai";
import { env } from "../config";

const openaiClient = env.OPENAI_API_KEY
  ? new OpenAI({
      apiKey: env.OPENAI_API_KEY,
    })
  : null;

export { openaiClient };
