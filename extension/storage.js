const SESSION_KEY = "dojang.session";
const GITHUB_KEY = "dojang.github";

export async function protectStorage() {
  const { local, session } = chrome.storage;
  await local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });
  const saved = await local.get([SESSION_KEY, GITHUB_KEY]);
  const github = saved[GITHUB_KEY];
  const { token, ...selection } = github ?? {};
  if (!saved[SESSION_KEY] && (!github || !Object.hasOwn(github, "token"))) return;
  const credentials = await session.get([SESSION_KEY, GITHUB_KEY]);
  if (saved[SESSION_KEY] && !credentials[SESSION_KEY])
    await session.set({ [SESSION_KEY]: saved[SESSION_KEY] });
  if (token && !credentials[GITHUB_KEY])
    await session.set({ [GITHUB_KEY]: { login: selection.login, token } });
  if (github && "token" in github) await local.set({ [GITHUB_KEY]: selection });
  await local.remove(SESSION_KEY);
}
