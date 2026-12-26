import { expect, it } from "vitest";
import { signalLive, waitForActivity } from "./live";

it("yalnız hedefin etkin cihazlarını uyandırır, kapanan bağlantıyı temizler", async () => {
  const controller = new AbortController();
  const a = waitForActivity("a", "one", controller.signal);
  const b = waitForActivity("b", "two", controller.signal);
  const c = waitForActivity("c", "one", controller.signal);
  signalLive(["one"]);
  controller.abort();
  expect(await Promise.all([a,b,c])).toEqual([true,false,true]);
});
it("aynı oturumla yeni bağlantı kurulduğunda eskisini bitirir", async () => {
  const { signal } = new AbortController();
  const one = waitForActivity("a", "one", signal);
  const two = waitForActivity("a", "one", signal, 10);
  expect(await Promise.all([one,two])).toEqual([false,false]);
});
