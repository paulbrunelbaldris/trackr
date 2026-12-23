// Where the app finds its data. The news itself lives in the PRIVATE repo; this public
// app only knows its name and reads it with the access key saved on the phone.
const isLocal = ["localhost", "127.0.0.1"].includes(location.hostname);
const forcedMode = new URLSearchParams(location.search).get("data"); // testing: ?data=github

export const CONFIG = {
  version: "0.1.0",
  owner: "paulbrunelbaldris", // GitHub account that owns the private repo
  repo: "app-trackr",
  branch: "main",
  // "local": read ../data/ from the project folder (python -m http.server at the project root).
  // "github": read the private repo through the GitHub API.
  dataMode: forcedMode === "github" || forcedMode === "local" ? forcedMode : isLocal ? "local" : "github",
  localDataRoot: "../data/",
};
