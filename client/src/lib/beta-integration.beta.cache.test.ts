import { describe, expect, it } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { clearBetaQueries, newAuthGeneration } from "./beta-integration.beta.cache";

describe("Beta cache isolation", () => {
  it("aborts real deferred query, removes old result and preserves all normal router caches", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    for (const path of [["inventory", "list"], ["balance", "list"], ["tasks", "list"], ["household", "getActivityHistory"], ["household", "getHouseholdMembers"]]) client.setQueryData([path], "normal");
    let resolve!: (value: string) => void; let aborted = false;
    const key = [["garden", "overview"]];
    const pending = client.fetchQuery({ queryKey: key, queryFn: ({ signal }) => {
      signal.addEventListener("abort", () => { aborted = true; });
      return new Promise<string>(r => { resolve = r; });
    } }).catch(() => undefined);
    client.setQueryData([["warehouse", "getLowStock"]], true);
    client.setQueryData([["warehouseAdvanced", "getDashboardInsights"]], true);
    client.setQueryData([["household", "getMemberStatistics"]], true);
    clearBetaQueries(client);
    expect(aborted).toBe(true);
    resolve("late private response"); await pending; await Promise.resolve();
    expect(client.getQueryData(key)).toBeUndefined();
    expect(client.getQueryCache().getAll()).toHaveLength(5);
    expect(client.getQueryData([["inventory", "list"]])).toBe("normal");
    expect(client.getQueryData([["household", "getActivityHistory"]])).toBe("normal");
    client.clear();
  });
  it("identity change removes personal proofs; bare toggle never removes them", () => {
    const client = new QueryClient();
    const profile = [["userProfile", "getProfile"], { input: { authGeneration: 1 } }];
    const membership = ["beta-integration.beta.membership", 1, 7, 4];
    client.setQueryData(profile, true); client.setQueryData(membership, true);
    clearBetaQueries(client);
    expect(client.getQueryData(profile)).toBe(true); expect(client.getQueryData(membership)).toBeUndefined();
    clearBetaQueries(client, true);
    expect(client.getQueryData(profile)).toBeUndefined(); client.clear();
  });
  it("A-B-A and provider remount never reuse a generation", () => {
    const generations = [newAuthGeneration(), newAuthGeneration(), newAuthGeneration(), newAuthGeneration()];
    expect(new Set(generations).size).toBe(4);
  });
});
