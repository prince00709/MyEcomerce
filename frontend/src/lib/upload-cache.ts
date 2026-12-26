import type { QueryClient } from "@tanstack/react-query";
import type { InternalAxiosRequestConfig } from "axios";

let queryClient: QueryClient | null = null;

export function bindUploadQueryClient(client: QueryClient) {
  queryClient = client;
}

export function invalidateUploadLibraries() {
  if (!queryClient) return;
  void queryClient.invalidateQueries({ queryKey: ["admin-uploads"] });
  void queryClient.invalidateQueries({ queryKey: ["seller-uploads"] });
  void queryClient.invalidateQueries({ queryKey: ["media-library"] });
}

function requestPath(config: InternalAxiosRequestConfig) {
  const raw = config.url || "";
  try {
    const parsed = new URL(raw, "http://local.invalid");
    return parsed.pathname.replace(/\/+$/, "") || "/";
  } catch {
    return raw.split("?")[0].replace(/\/+$/, "") || "/";
  }
}

export function invalidateUploadsIfNeeded(config: InternalAxiosRequestConfig | undefined) {
  if (!config) return;
  const method = (config.method || "get").toLowerCase();
  const path = requestPath(config);
  const uploaded = method === "post" && (path === "/uploads" || path.endsWith("/uploads"));
  const removed =
    method === "delete" && (/\/uploads\/\d+$/.test(path) || /\/admin\/uploads\/\d+$/.test(path));
  if (uploaded || removed) invalidateUploadLibraries();
}
