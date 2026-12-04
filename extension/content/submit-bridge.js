(function () {
  if (window.dojangTakeSubmission) return;
  let attempt = null;
  window.addEventListener("dojang:submit-start", ({ detail }) => {
    if (typeof detail?.id === "string" && typeof detail?.attemptId === "string")
      attempt = { id: detail.id, attemptId: detail.attemptId, expires: Date.now() + 10_000 };
  });
  window.dojangTakeSubmission = (id) => {
    if (!attempt || attempt.id !== id || Date.now() > attempt.expires) return null;
    const { attemptId } = attempt;
    attempt = null;
    return attemptId;
  };
})();
