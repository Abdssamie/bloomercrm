import { httpRouter } from "convex/server";
import { authKit } from "./auth";
import { composio } from "./composio";

const http = httpRouter();
authKit.registerRoutes(http);
composio.registerRoutes(http);

export default http;
