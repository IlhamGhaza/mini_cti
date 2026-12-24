export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const intervalSec = Number(process.env.WAZUH_SYNC_INTERVAL_SEC ?? 30);
    if (!Number.isFinite(intervalSec) || intervalSec <= 0) return;

    const g = globalThis as unknown as {
      __miniCtiWazuhWorkerStarted?: boolean;
    };
    if (g.__miniCtiWazuhWorkerStarted) return;
    g.__miniCtiWazuhWorkerStarted = true;

    const { runWazuhSync } = await import("./lib/wazuh-sync");

    const tick = async () => {
      try {
        const res = await runWazuhSync({ useCheckpoint: true, size: 100 });
        if (!res.skipped && (res.newEvents > 0 || res.incidentsCreated > 0)) {
          console.log(
            `[wazuh-worker] synced ${res.newEvents} new events, ${res.incidentsCreated} new incidents`
          );
        }
      } catch (err) {
        console.warn(
          `[wazuh-worker] sync failed (will retry):`,
          err instanceof Error ? err.message : err
        );
      }
    };

    console.log(
      `[wazuh-worker] background polling active every ${intervalSec}s`
    );
    setTimeout(tick, 5000);
    setInterval(tick, intervalSec * 1000);
  }
}
