export function socialDatabase(
  base: string,
  service: string,
  request = fetch,
) {
  async function rest<T>(
    path: string,
    method = "GET",
    payload?: unknown,
  ): Promise<T> {
    const response = await request(new URL("/rest/v1/" + path, base), {
      method,
      headers: {
        apikey: service,
        Authorization: "Bearer " + service,
        "content-type": "application/json",
        Prefer: "return=representation",
      },
      body: payload === undefined ? undefined : JSON.stringify(payload),
      redirect: "error",
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) throw new Error("database_http_" + response.status);
    return await response.json() as T;
  }

  const rpc = <T>(name: string, payload: unknown) =>
    rest<T>("rpc/" + name, "POST", payload);

  return { rest, rpc };
}
