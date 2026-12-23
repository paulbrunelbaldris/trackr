// Reading data files (data/<feature>/...) from the private repo, or locally during development.
import { CONFIG } from "./config.js";

const TOKEN_KEY = "trackr.githubToken";

export const getToken = () => localStorage.getItem(TOKEN_KEY) || "";
export const setToken = (token) => localStorage.setItem(TOKEN_KEY, token.trim());
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);
export const needsToken = () => CONFIG.dataMode === "github" && !getToken();

// kind: "no-token" | "auth" | "missing" | "offline" | "server"
export class DataError extends Error {
  constructor(kind, message) {
    super(message);
    this.kind = kind;
  }
}

function request(path) {
  if (CONFIG.dataMode === "local") {
    return fetch(CONFIG.localDataRoot + path, { cache: "no-store" });
  }
  const token = getToken();
  if (!token) throw new DataError("no-token", "No access key saved yet.");
  const url = `https://api.github.com/repos/${CONFIG.owner}/${CONFIG.repo}/contents/data/${path}?ref=${CONFIG.branch}`;
  return fetch(url, {
    cache: "no-store",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github.raw+json",
      "X-GitHub-Api-Version": "2022-11-28",
    },
  });
}

export async function getJSON(path) {
  let response;
  try {
    response = await request(path);
  } catch (err) {
    if (err instanceof DataError) throw err;
    throw new DataError("offline", "Can't reach GitHub. Check your connection.");
  }
  if (response.status === 401 || response.status === 403) {
    throw new DataError("auth", "GitHub didn't accept the access key.");
  }
  if (response.status === 404) throw new DataError("missing", `Nothing found at ${path}.`);
  if (!response.ok) throw new DataError("server", `GitHub answered with error ${response.status}.`);
  return response.json();
}
