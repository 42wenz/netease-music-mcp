// One-shot IM login that returns a chatroom enter ticket, then waits to be killed.
// Kept in its own process because node-nim cleanup can hang a native thread.
import { mkdirSync } from "node:fs";

console.log = (...args) => console.error(...args);

const step = (name) => console.error(`ticket: ${name} +${Date.now() - t0}ms`);
const t0 = Date.now();

process.once("message", async (req) => {
  try {
    step("start");
    mkdirSync(req.dataDir, { recursive: true });
    const mod = await import("node-nim");
    step("sdk loaded");
    const nim = mod.default ?? mod;
    const client = new nim.NIMClient();
    const plugin = new nim.NIMPlugin();
    const config = { database_encrypt_key_: req.appKey, use_https_: true, sdk_log_level_: 2 };
    if (!client.init(req.appKey, req.dataDir + "/", "", config)) throw new Error("IM client init failed");
    step("client init ok");
    client.initEventHandlers();
    plugin.initEventHandlers();
    step("login begin");
    const [login] = await client.login(req.appKey, req.accId, req.token, null, "");
    if (Number(login?.res_code_) !== 200) throw new Error(`IM login failed code=${login?.res_code_}`);
    step(`login done code=${login?.res_code_}`);
    const result = await plugin.chatRoomRequestEnterAsync(req.roomNumber, null, "");
    step(`ticket done code=${result?.[0]}`);
    process.send({ ok: true, result });
  } catch (error) {
    process.send({ ok: false, error: String(error?.message || error) });
  }
});

setInterval(() => {}, 60_000);
