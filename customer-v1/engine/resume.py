"""Conservative resume classification for the isolated installer."""
from api_probe import REF

EXPECTED = frozenset(("r54_reply_claims","r54_reply_controls","social_admin_drafts","social_admin_updates","social_comment_notifications","social_keyword_posts","social_keywords","social_notification_switch","social_reply_switch"))
FUNCTIONS = {"social-admin":False,"social-webhook":False,"social-worker":True}

def classify(ref, tables, functions, schema_verified=False, *, expected_ref=REF):
    # The caller must bind expected_ref to its independently verified project.
    import re
    if not re.fullmatch(r"[a-z0-9]{20}", expected_ref) or ref != expected_ref:
        raise ValueError("Wrong project")
    tables = frozenset(tables)
    if not tables:
        if functions:
            raise ValueError("Unexpected functions in empty database")
        return "fresh"
    if tables != EXPECTED or not schema_verified:
        raise ValueError("Schema not verified; manual review required")
    seen = set()
    for f in functions:
        slug = f.get("slug")
        if slug not in FUNCTIONS or slug in seen or f.get("status") != "ACTIVE" or f.get("verify_jwt") is not FUNCTIONS[slug]:
            raise ValueError("Function inventory mismatch")
        seen.add(slug)
    return "resume"

def missing_functions(functions):
    return tuple(n for n in FUNCTIONS if n not in {f["slug"] for f in functions})
