const MAX_WAIT = 20 * 60_000;
const BOJ = "dojang.baekjoon";
const work = new Map();

function keys(tabId) {
  return { problem: `${BOJ}.problem.${tabId}`, pending: `${BOJ}.pending.${tabId}` };
}

export async function baekjoonPending(type, message, tabId, getTarget, problemId) {
  const active = work.get(tabId) ?? Promise.resolve();
  const task = active.catch(() => {}).then(() => run(type, message, keys(tabId), getTarget, problemId));
  work.set(tabId, task);
  try {
    return await task;
  } finally {
    if (work.get(tabId) === task) work.delete(tabId);
  }
}

async function run(type, message, keys, getTarget, problemId) {
  const storage = chrome.storage.session;
  if (type === "boj-problem") {
    await storage.set({ [keys.problem]: { ...message.problem, expires: Date.now() + 60 * 60_000 } });
    return {};
  }
  if (type === "boj-submit") {
    const target = await getTarget();
    if (!target) return {};
    const { id, user, code, language } = message;
    const cached = (await storage.get(keys.problem))[keys.problem];
    const problem = cached?.id === id && cached.expires > Date.now() ? cached : null;
    await storage.set({
      [keys.pending]: {
        id, user, code, language, sentAt: message.sentAt, recordKey: crypto.randomUUID(), problem, target,
      },
    });
    await storage.remove(keys.problem);
    return {};
  }
  const pending = (await storage.get(keys.pending))[keys.pending];
  if (!pending) return {};
  if (Date.now() - pending.sentAt >= MAX_WAIT ||
      (type === "boj-finish" && message.recordKey === pending.recordKey)) {
    await storage.remove(keys.pending);
    return {};
  }
  if (pending.id !== problemId) return {};
  if (type === "boj-match" && message.recordKey === pending.recordKey)
    await storage.set({ [keys.pending]: { ...pending, solutionId: message.solutionId } });
  return type === "boj-pending" ? { pending } : {};
}

export function clearBaekjoonTab(tabId) {
  return (work.get(tabId) ?? Promise.resolve()).catch(() => {}).then(() => {
    const { problem, pending } = keys(tabId);
    return chrome.storage.session.remove([problem, pending]);
  });
}

export async function clearBaekjoonPending() {
  await Promise.allSettled(work.values());
  const storage = chrome.storage.session;
  const keys = Object.keys(await storage.get(null)).filter((key) => key.startsWith(`${BOJ}.`));
  if (keys.length) await storage.remove(keys);
}
