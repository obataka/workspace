/**
 * @typedef {{ok: true, value: any} | {ok: false, code: string, message: string}} JobResult
 * @typedef {"waiting" | "running"} JobStatus
 */

/**
 * 要約の直列キューを作る（spec FR-016・017）。同時に実行するのは1件だけ。
 * 同じ動画IDの要求は、実行中・順番待ちのどちらでも新しい処理を作らず、同じ結果を返す。
 * 失敗・時間切れは例外ではなく結果として返し、後続の処理を進める。自動の再試行はしない。
 * キューが待つのは timeoutMs まで。超えた処理は結果上は打ち切るが、run の実体を止める仕組みは持たない
 * （エンジン側の上限をキューより短くして、先に終わらせる前提。plan/DECISIONS.md の ST2 を参照）。
 * @param {{run: (videoId: string) => Promise<any>, timeoutMs: number}} options run は1件の処理、timeoutMs は1件の上限
 * @returns {{enqueue: (videoId: string, onStatus?: (status: JobStatus) => void) => Promise<JobResult>}}
 */
export function createQueue({ run, timeoutMs }) {
  /** @type {Map<string, {promise: Promise<JobResult>, resolve: (r: JobResult) => void, status: JobStatus, listeners: Set<Function>}>} */
  const jobs = new Map();
  /** @type {string[]} */
  const pending = [];
  let running = false;

  /**
   * 1つの通知先へ通知する。失敗は握りつぶす（通知は最善努力。結果の配送には影響させない）。
   * @param {Function} listener 通知先
   * @param {JobStatus} status 状態
   */
  function notify(listener, status) {
    try {
      listener(status);
    } catch {
      // 通知先の失敗で、キューを止めない
    }
  }

  /**
   * 状態を変えて、購読者へ通知する。
   * @param {{status: JobStatus, listeners: Set<Function>}} job 対象
   * @param {JobStatus} status 新しい状態
   */
  function setStatus(job, status) {
    job.status = status;
    job.listeners.forEach((listener) => notify(listener, status));
  }

  /**
   * 1件を、上限つきで実行し、結果の形にそろえる。
   * @param {string} videoId 動画ID
   * @returns {Promise<JobResult>}
   */
  async function execute(videoId) {
    let timer;
    const timedOut = new Promise((resolve) => {
      timer = setTimeout(() => resolve({ ok: false, code: "TIMEOUT", message: "時間切れになりました" }), timeoutMs);
    });
    try {
      return await Promise.race([run(videoId).then((value) => ({ ok: true, value })), timedOut]);
    } catch (e) {
      return { ok: false, code: e?.code ?? "ERROR", message: e?.message ?? String(e) };
    } finally {
      clearTimeout(timer);
    }
  }

  /** 空いていれば、次の1件を始める。 */
  async function pump() {
    if (running || pending.length === 0) return;
    running = true;
    const videoId = pending.shift();
    const job = jobs.get(videoId);
    setStatus(job, "running");
    const result = await execute(videoId);
    jobs.delete(videoId);
    running = false;
    job.resolve(result);
    pump();
  }

  return {
    enqueue(videoId, onStatus = () => {}) {
      const existing = jobs.get(videoId);
      if (existing) {
        existing.listeners.add(onStatus);
        notify(onStatus, existing.status);
        return existing.promise;
      }
      let resolve;
      const promise = new Promise((res) => (resolve = res));
      const job = { promise, resolve, status: "waiting", listeners: new Set([onStatus]) };
      jobs.set(videoId, job);
      pending.push(videoId);
      pump();
      // 空いていて即座に始まった場合は running を通知済み。まだ待つ場合だけ waiting を通知する。
      if (job.status === "waiting") notify(onStatus, "waiting");
      return promise;
    },
  };
}
