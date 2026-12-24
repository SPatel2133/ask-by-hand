// Checks that the key works, with requests that cost nothing. Never prints the key.
import { call } from "./sign-speak.mjs";

for (const path of ["/models", "/avatars"]) {
  try {
    const { data } = await call("GET", path);
    console.log(path, data.map((x) => x.id).join(", "));
  } catch (error) {
    console.log("FAILED", error.message);
    process.exitCode = 1;
  }
}
