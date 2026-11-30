import { handleRequest } from "./index.ts";

const key = "test-scheduler-key-not-a-real-secret";
const staging = "https://vnvrkbeyrhatbnjhglmv.supabase.co";
const baseline = "2026-01-01T00:00:00Z";
const fresh = "2026-01-02T00:00:00Z";
const rule = {
  keyword: "自動化",
  reply_text: "固定回覆",
  global: true,
  post_ids: [],
};
const env: Record<string, string> = {
  SOCIAL_SCHEDULER_KEY: key,
  SUPABASE_URL: staging,
  SUPABASE_SERVICE_ROLE_KEY: "test-service",
  FB_PAGE_ID: "100",
  FB_PAGE_ACCESS_TOKEN: "test-graph",
  SOCIAL_SEND_ENABLED: "true",
  SOCIAL_FB_SEND_ENABLED: "true",
  SOCIAL_FB_SINGLE_TEST_COMMENT_ID: "10_20",
};

function equal(actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(
      `Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
    );
  }
}

async function fixture(
  test: (state: {
    calls: string[];
    posts: unknown[];
    active: boolean;
    receipts: string[];
    receiptReadFails: boolean;
  }) => Promise<void>,
) {
  const prior = Object.fromEntries(
    Object.keys(env).map((key) => [key, Deno.env.get(key)]),
  );
  const realFetch = globalThis.fetch;
  const state = {
    calls: [] as string[],
    active: true,
    receipts: [] as string[],
    receiptReadFails: false,
    posts: [{
      id: "100_10",
      comments: {
        data: [
          {
            id: "10_20",
            message: "自動化",
            from: { id: "200" },
            created_time: fresh,
          },
          { id: "10_21", message: "自動化", created_time: fresh },
          {
            id: "10_22",
            message: "自動化",
            from: { id: "100" },
            created_time: fresh,
          },
          {
            id: "10_20",
            message: "自動化",
            from: { id: "200" },
            created_time: fresh,
          },
        ],
        paging: { next: "https://unexpected.test/never-follow" },
      },
    }, {
      id: "101_10",
      comments: { data: [{ id: "30", message: "自動化" }] },
    }] as unknown[],
  };
  let reserved = false;
  try {
    for (const [name, value] of Object.entries(env)) Deno.env.set(name, value);
    globalThis.fetch = ((input, init) => {
      const url = new URL(String(input));
      const method = init?.method ?? "GET";
      state.calls.push(method + " " + url.pathname);
      if (url.origin === "https://graph.facebook.com") {
        equal(init?.redirect, "error");
        if (url.pathname === "/v22.0/me/posts" && method === "GET") {
          equal(url.searchParams.get("limit"), "5");
          equal(
            url.searchParams.get("fields"),
            "id,message,comments.limit(5){id,message,from,created_time}",
          );
          return Promise.resolve(Response.json({ data: state.posts }));
        }
        if (url.pathname === "/v22.0/10_20/comments" && method === "POST") {
          equal(
            String(init?.body),
            new URLSearchParams({ message: rule.reply_text }).toString(),
          );
          if (!reserved) throw new Error("Publish before atomic claim");
          return Promise.resolve(Response.json({ id: "test-reply" }));
        }
      }
      if (url.origin === staging) {
        switch (url.pathname) {
          case "/rest/v1/rpc/social_rules":
            return Promise.resolve(Response.json([rule]));
          case "/rest/v1/social_reply_switch":
            return Promise.resolve(
              Response.json([{
                enabled: state.active,
                activated_at: baseline,
              }]),
            );
          case "/rest/v1/rpc/social_reserve_reply": {
            const args = JSON.parse(String(init?.body));
            equal([
              args.p_platform,
              args.p_comment,
              args.p_post,
              args.p_created,
              args.p_activation,
            ], ["facebook", "10_20", "100_10", fresh, baseline]);
            const won = !reserved;
            reserved = true;
            return Promise.resolve(Response.json(won));
          }
          case "/rest/v1/r54_reply_claims":
            if (method === "GET") {
              equal(url.searchParams.get("platform"), "eq.facebook");
              equal(url.searchParams.get("select"), "response_id");
              if (state.receiptReadFails) {
                return Promise.resolve(Response.json({}, { status: 503 }));
              }
              const selected = url.searchParams.get("response_id") ?? "";
              const ids = selected.slice(4, -1).split(",");
              return Promise.resolve(Response.json(
                state.receipts.filter((id) => ids.includes(id)).map((
                  response_id,
                ) => ({ response_id })),
              ));
            }
            equal(method, "PATCH");
            equal(JSON.parse(String(init?.body)).response_id, "test-reply");
            return Promise.resolve(Response.json([{}]));
        }
      }
      throw new Error("Unexpected fetch " + url.pathname);
    }) as typeof fetch;
    await test(state);
  } finally {
    globalThis.fetch = realFetch;
    for (const [name, value] of Object.entries(prior)) {
      if (value === undefined) Deno.env.delete(name);
      else Deno.env.set(name, value);
    }
  }
}

function call(mode: string, comment_id?: string, headers = true) {
  return handleRequest(
    new Request(staging + "/functions/v1/social-worker", {
      method: "POST",
      headers: headers ? { "x-social-scheduler-key": key } : {},
      body: JSON.stringify({ task: "facebook_preview", mode, comment_id }),
    }),
  );
}

Deno.test("Facebook preview reads nested comments, counts matches and never reserves", async () => {
  await fixture(async ({ calls }) => {
    const res = await call("preview");
    equal(res.status, 200);
    const body = await res.json();
    equal([
      body.posts_checked,
      body.checked,
      body.matched,
      body.missing_author,
      body.own_comments,
      body.sends,
      body.status,
    ], [1, 3, 2, 1, 1, 0, "partial"]);
    equal(calls.sort(), [
      "GET /rest/v1/r54_reply_claims",
      "GET /v22.0/me/posts",
      "POST /rest/v1/rpc/social_rules",
    ]);
  });
});

Deno.test("Facebook explicit authorless test sends the fixed reply once and returns durable receipt", async () => {
  await fixture(async (state) => {
    state.posts = [{
      id: "100_10",
      comments: {
        data: [{ id: "10_20", message: "自動化", created_time: fresh }],
      },
    }];
    const first = await call("run", "10_20");
    const sent = await first.json();
    equal([first.status, sent.outcome, sent.sends, sent.reply_id], [
      200,
      "sent",
      1,
      "test-reply",
    ]);
    const second = await call("run", "10_20");
    const skipped = await second.json();
    equal([second.status, skipped.outcome, skipped.sends, skipped.reply_id], [
      200,
      "skipped",
      0,
      null,
    ]);
    equal(
      state.calls.filter((x) => x === "POST /v22.0/10_20/comments").length,
      1,
    );
  });
});

Deno.test("Facebook run rejects bad auth, wrong target, disabled switch and invalid timestamps", async () => {
  await fixture(async (state) => {
    equal((await call("run", "10_20", false)).status, 401);
    equal((await call("run", "10_21")).status, 403);
    equal((await call("run")).status, 403);
    equal(state.calls, []);
    state.active = false;
    equal((await call("run", "10_20")).status, 403);
    state.active = true;
    for (
      const item of [
        {
          id: "10_20",
          message: "自動化",
          created_time: baseline,
        },
        {
          id: "10_20",
          message: "自動化",
          created_time: "2099-01-01T00:00:00Z",
        },
        { id: "10_20", message: "自動化" },
      ]
    ) {
      state.posts = [{ id: "100_10", comments: { data: [item] } }];
      const res = await call("run", "10_20");
      const body = await res.json();
      equal([res.status, body.outcome, body.sends], [200, "disabled", 0]);
    }
    equal(
      state.calls.some((x) =>
        x.includes("social_reserve_reply") || x.startsWith("POST /v22")
      ),
      false,
    );
  });
});

Deno.test("Facebook skips its own recorded reply and closes on a ledger read failure", async () => {
  await fixture(async (state) => {
    state.posts = [{
      id: "100_10",
      comments: {
        data: [{ id: "10_20", message: "自動化", created_time: fresh }],
      },
    }];
    state.receipts = ["10_20"];
    const preview = await (await call("preview")).json();
    equal([
      preview.checked,
      preview.matched,
      preview.missing_author,
      preview.own_comments,
    ], [1, 0, 1, 1]);
    const run = await (await call("run", "10_20")).json();
    equal([run.outcome, run.sends], ["target_not_eligible", 0]);
    state.receiptReadFails = true;
    const failed = await call("run", "10_20");
    equal(failed.status, 502);
    equal(
      state.calls.some((x) =>
        x.includes("social_reserve_reply") || x.startsWith("POST /v22")
      ),
      false,
    );
  });
});
