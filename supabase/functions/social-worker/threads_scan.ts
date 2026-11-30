import {
  deliver,
  eligible,
  graphDelivery,
  matchRule,
  normalize,
  sendTargetConfigured,
  socialDatabase,
} from "../shared/social.ts";

export default async function threadsScan(req: Request) {
  const scheduler = Deno.env.get("SOCIAL_SCHEDULER_KEY") || "";
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const base = Deno.env.get("SUPABASE_URL");
  const token = Deno.env.get("THREADS_ACCESS_TOKEN");
  if (req.method !== "POST") {
    return Response.json({ error: "method_not_allowed" }, { status: 405 });
  }
  if (
    !service || scheduler.length < 32 ||
    req.headers.get("x-social-scheduler-key") !== scheduler
  ) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!base || !token) {
    return Response.json({ error: "missing_configuration" }, { status: 503 });
  }
  const input = await req.json().catch(() => null);
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return Response.json({ error: "invalid_payload" }, { status: 400 });
  }
  const { mode = "preview" } = input;
  if (!["preview", "scan_preview", "scan"].includes(mode)) {
    return Response.json({ error: "invalid_mode" }, { status: 400 });
  }

  // Only the target captured for this invocation can enter the delivery path.
  const testTarget = Deno.env.get("SOCIAL_THREADS_SINGLE_TEST_COMMENT_ID");
  const targetConfigured = typeof testTarget === "string" &&
    /^\d+$/.test(testTarget);
  if (mode === "scan" && !targetConfigured) {
    return Response.json({ error: "send_disabled", sent: 0 }, { status: 403 });
  }

  const db = socialDatabase(base, service);
  const deadline = Date.now() + 25000;
  async function graph(path: string, form?: URLSearchParams) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw Error("scan_deadline");
    const response = await fetch("https://graph.threads.net/v1.0/" + path, {
      method: form ? "POST" : "GET",
      body: form,
      headers: { Authorization: "Bearer " + token },
      redirect: "error",
      signal: AbortSignal.timeout(Math.min(8000, remaining)),
    });
    const data = await response.json().catch(() => null);
    return { response, data };
  }

  const coverage = { partial: false, scanFailures: 0 };
  async function* readPages(
    route: string,
    fields: string,
    limit: number,
    first?: Awaited<ReturnType<typeof graph>>,
  ): AsyncGenerator<Array<Record<string, unknown>>> {
    const query = new URLSearchParams({ fields, limit: String(limit) });
    for (let pageNumber = 1; pageNumber <= 2; pageNumber++) {
      const page = first ?? await graph(route + "?" + query).catch(() => null);
      first = undefined;
      if (!page?.response.ok || !Array.isArray(page.data?.data)) {
        coverage.scanFailures++;
        return;
      }
      coverage.partial ||= page.data.data.length > limit;
      yield page.data.data.slice(0, limit);
      if (!page.data.paging?.next) return;

      // Graph provides an opaque cursor. Keep our endpoint and query fields.
      const cursor = page.data.paging.cursors?.after;
      if (
        pageNumber === 2 || typeof cursor !== "string" || !cursor ||
        cursor.length > 2048 || cursor === query.get("after")
      ) {
        coverage.partial = true;
        return;
      }
      query.set("after", cursor);
    }
  }

  try {
    const activation = await db.activation();
    const enabled = activation !== null && targetConfigured &&
      sendTargetConfigured("threads", testTarget);
    if (mode === "preview") {
      return Response.json({
        mode,
        configured: true,
        db_send_enabled: activation !== null,
        baseline_ready: activation !== null,
        effective_send_enabled: enabled,
        single_test_target_configured: targetConfigured,
        scan_supported: true,
        external_sends: 0,
        production: "NO_GO",
      });
    }
    if (mode === "scan" && !enabled) {
      return Response.json({ error: "send_disabled", sent: 0 }, {
        status: 403,
      });
    }

    const [rules, me, posts] = await Promise.all([
      db.rules("threads"),
      graph("me?fields=id,username"),
      graph("me/threads?fields=id&limit=10"),
    ]);
    const own = typeof me.data?.username === "string"
      ? normalize(me.data.username)
      : "";
    if (
      !me.response.ok || !own || !posts.response.ok ||
      !Array.isArray(posts.data?.data)
    ) throw Error("threads_read_failed");

    let scanned = 0, matched = 0, eligibleMatches = 0;
    let postPages = 0, replyPages = 0;
    const seenPosts = new Set<string>();
    const seenReplies = new Set<string>();
    const outcomes = {
      sent: 0,
      failed: 0,
      uncertain: 0,
      skipped: 0,
      disabled: 0,
    };
    scan:
    for await (const postRows of readPages("me/threads", "id", 10, posts)) {
      postPages++;
      for (const item of postRows) {
        if (Date.now() >= deadline) {
          coverage.scanFailures++;
          break scan;
        }
        const post = String(item?.id || "");
        if (!/^\d+$/.test(post) || seenPosts.has(post)) continue;
        seenPosts.add(post);
        for await (
          const replies of readPages(
            post + "/replies",
            "id,text,username,timestamp",
            50,
          )
        ) {
          replyPages++;
          for (const c of replies) {
            if (Date.now() >= deadline) {
              coverage.scanFailures++;
              break scan;
            }
            scanned++;
            const comment = String(c?.id || "");
            if (!/^\d+$/.test(comment) || seenReplies.has(comment)) continue;
            seenReplies.add(comment);
            const username = typeof c?.username === "string"
              ? normalize(c.username)
              : "";
            if (!username || username === own) continue;
            const rule = matchRule(rules, post, String(c.text || ""));
            if (!rule) continue;
            matched++;
            if (eligible(c.timestamp, activation)) eligibleMatches++;
            if (mode !== "scan" || comment !== testTarget) continue;
            const result = await deliver(db, {
              platform: "threads",
              comment,
              post,
              activation,
              timestamp: typeof c.timestamp === "string" ? c.timestamp : "",
            }, async () => {
              const form = new URLSearchParams({
                media_type: "TEXT",
                text: rule.reply_text,
                reply_to_id: comment,
                auto_publish_text: "true",
              });
              const { response, data } = await graph("me/threads", form);
              return graphDelivery(response, data);
            }).catch(() => "uncertain" as const);
            outcomes[result]++;
          }
        }
      }
    }
    const aggregate = {
      scanned,
      matched,
      eligible_matches: eligibleMatches,
      scanFailures: coverage.scanFailures,
      post_pages: postPages,
      reply_pages: replyPages,
      partial: coverage.partial || coverage.scanFailures > 0,
    };
    if (mode === "scan_preview") {
      console.info(JSON.stringify({
        event: "threads_scan_coverage",
        task: "threads_scan",
        mode,
        ...aggregate,
        sent: outcomes.sent,
      }));
    }
    return Response.json({
      mode,
      ...aggregate,
      ...outcomes,
      production: "NO_GO",
    });
  } catch {
    return Response.json(
      { error: "threads_scan_failed", production: "NO_GO" },
      { status: 502 },
    );
  }
}
