import "server-only";

import { serverEnv, publicEnv } from "@/lib/env";
import { createGraphClient } from "@/lib/meta/graph";

export function getGraph() {
  return createGraphClient({
    baseUrl: serverEnv("META_GRAPH_BASE_URL"),
    version: serverEnv("META_GRAPH_VERSION"),
    appId: serverEnv("META_APP_ID"),
    appSecret: serverEnv("META_APP_SECRET"),
  });
}

export const META_CALLBACK_PATH = "/api/meta/callback";
export const metaRedirectUri = () => `${publicEnv.appUrl}${META_CALLBACK_PATH}`;
