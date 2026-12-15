export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { database } = await import("./lib/cms-db.ts");
    await database();
    const state = globalThis as typeof globalThis & {
      actifyScheduler?: NodeJS.Timeout;
      actifyLakeWorker?: NodeJS.Timeout;
    };
    if (
      !state.actifyScheduler &&
      process.env.NEXT_PHASE !== "phase-production-build"
    ) {
      const { publishDue } = await import("./lib/cms-store.ts");
      const tick = () =>
        void publishDue().catch(() =>
          console.error("Publication scheduler failed; retrying in 30s"),
        );
      state.actifyScheduler = setInterval(tick, 30000);
      state.actifyScheduler.unref();
      tick();
      const { tickStories } = await import("./lib/lake-ai/worker.ts");
      state.actifyLakeWorker = setInterval(tickStories, 10000);
      state.actifyLakeWorker.unref();
      void tickStories();
    }
  }
}
