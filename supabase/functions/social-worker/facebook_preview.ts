import {
  deliver,
  graphDelivery,
  matchRule,
  sendTargetConfigured,
  socialDatabase,
} from "../shared/social.ts";

const staging = "https://vnvrkbeyrhatbnjhglmv.supabase.co";
const graph = "https://graph.facebook.com/v22.0/";
const limit = 5;
const commentId = /^\d+(?:_\d+)?$/;

export default async function facebookPreview(req: Request) {
  const base = Deno.env.get("SUPABASE_URL");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const page = Deno.env.get("FB_PAGE_ID");
  if (!base || !service || !page || !/^\d+$/.test(page)) {
    return Response.json({ error: "missing_configuration", sends: 0 }, {
      status: 503,
    });
  }
  const { mode, events, comment_id } = await req.json();
  const db = socialDatabase(base, service);
  if (
    mode === "run" && (
      base !== staging || typeof comment_id !== "string" ||
      !commentId.test(comment_id) ||
      !sendTargetConfigured("facebook", comment_id)
    )
  ) {
    return Response.json({ error: "single_test_disabled", sends: 0 }, {
      status: 403,
    });
  }

  if (mode === "preview" || mode === "run") {
    const token = Deno.env.get("FB_PAGE_ACCESS_TOKEN");
    if (!token) {
      return Response.json({ error: "missing_configuration", sends: 0 }, {
        status: 503,
      });
    }

    try {
      const activation = mode === "run" ? await db.activation() : null;
      if (mode === "run" && !activation) {
        return Response.json({ error: "single_test_disabled", sends: 0 }, {
          status: 403,
        });
      }

      const fields =
        "id,message,comments.limit(5){id,message,from,created_time}";
      const query = new URLSearchParams({ fields, limit: String(limit) });
      const headers = { Authorization: "Bearer " + token };
      const [rules, response] = await Promise.all([
        db.rules("facebook"),
        fetch(graph + "me/posts?" + query, {
          headers,
          redirect: "error",
          signal: AbortSignal.timeout(8000),
        }),
      ]);
      const posts = await response.json().catch(() => null);
      if (!response.ok || !Array.isArray(posts?.data)) {
        return Response.json(
          {
            error: "facebook_posts_unavailable",
            http_status: response.status,
            sends: 0,
          },
          { status: 502 },
        );
      }
      const candidates = new Map<string, {
        postId: string;
        author: unknown;
        message: unknown;
        created: unknown;
      }>();
      const seenPosts = new Set<string>();
      let matched = 0;
      let missingAuthor = 0;
      let ownComments = 0;
      let partial = posts.data.length > limit || Boolean(posts.paging?.next);
      let outcome: string | null = null;
      let replyId: string | null = null;

      for (const post of posts.data.slice(0, limit)) {
        const postId = post?.id;
        if (
          typeof postId !== "string" || !/^\d+_\d+$/.test(postId) ||
          !postId.startsWith(page + "_") || seenPosts.has(postId)
        ) continue;
        seenPosts.add(postId);

        const comments = post.comments;
        if (comments === undefined) continue;
        if (!Array.isArray(comments?.data)) {
          partial = true;
          continue;
        }
        partial ||= comments.data.length > limit ||
          Boolean(comments.paging?.next);
        for (const item of comments.data.slice(0, limit)) {
          const id = item?.id;
          if (
            typeof id !== "string" || !commentId.test(id) || candidates.has(id)
          ) {
            continue;
          }
          candidates.set(id, {
            postId,
            author: item.from?.id,
            message: item.message,
            created: item.created_time,
          });
        }
      }

      // Graph can omit authors; provider reply IDs are independent evidence of
      // our own output. A failed ledger read must not permit a reply.
      const ownReplyIds = new Set<string>();
      if (candidates.size > 0) {
        const query = new URLSearchParams({
          platform: "eq.facebook",
          response_id: "in.(" + [...candidates.keys()].join(",") + ")",
          select: "response_id",
        });
        const receipts = await db.rest<{ response_id: string }[]>(
          "r54_reply_claims?" + query,
        );
        if (
          !Array.isArray(receipts) ||
          receipts.some((row) => !candidates.has(row?.response_id))
        ) {
          throw Error("invalid_facebook_receipts");
        }
        for (const row of receipts) ownReplyIds.add(row.response_id);
      }

      for (const [id, { postId, author, message, created }] of candidates) {
        const knownAuthor = typeof author === "string" &&
          /^\d+$/.test(author);
        if (!knownAuthor) missingAuthor++;
        if (author === page || ownReplyIds.has(id)) {
          ownComments++;
          continue;
        }
        const rule = typeof message === "string"
          ? matchRule(rules, postId, message)
          : undefined;
        if (!rule) continue;
        matched++;
        if (mode !== "run" || id !== comment_id) continue;
        // This path is reachable only for the exact operator-configured ID
        // explicitly supplied in a Staging single-test run.
        if (typeof created !== "string") {
          outcome = "disabled";
          continue;
        }
        outcome = await deliver(db, {
          platform: "facebook",
          comment: id,
          post: postId,
          timestamp: created,
          activation,
        }, async () => {
          const sent = await fetch(graph + id + "/comments", {
            method: "POST",
            headers,
            body: new URLSearchParams({ message: rule.reply_text }),
            redirect: "error",
            signal: AbortSignal.timeout(8000),
          });
          const delivery = graphDelivery(
            sent,
            await sent.json().catch(() => null),
          );
          replyId = delivery.responseId ?? null;
          return delivery;
        });
      }

      const sends = Number(outcome === "sent");
      return Response.json({
        status: partial ? "partial" : "pass",
        posts_checked: seenPosts.size,
        posts_discovered: seenPosts.size,
        missing_author: missingAuthor,
        own_comments: ownComments,
        checked: candidates.size,
        matched,
        sends,
        uncertain: Number(outcome === "uncertain"),
        preview_only: mode === "preview",
        ...(mode === "run"
          ? {
            outcome: outcome ?? "target_not_eligible",
            reply_id: sends ? replyId : null,
          }
          : {}),
        production: "NO_GO",
      });
    } catch {
      return Response.json({ error: "facebook_scan_failed", sends: 0 }, {
        status: 502,
      });
    }
  }

  const rules = await db.rules("facebook");
  const seen = new Set<string>();
  const matches = [];
  const input = Array.isArray(events) ? events.slice(0, 100) : [];
  for (const event of input) {
    const id = String(event?.comment_id || "");
    const author = String(event?.author_id || "");
    if (
      !id || !author || author === page || String(event?.page) !== page ||
      seen.has(id)
    ) continue;
    seen.add(id);
    const rule = matchRule(
      rules,
      String(event.post_id || ""),
      String(event.message || ""),
    );
    if (rule) matches.push({ comment_id: id, proposed_reply: rule.reply_text });
  }
  return Response.json({
    status: "simulated",
    scanned: input.length,
    matched: matches.length,
    matches,
    sent: 0,
    writes: 0,
  });
}
