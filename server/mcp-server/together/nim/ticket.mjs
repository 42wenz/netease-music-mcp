// One-shot IM login that returns a chatroom enter ticket, then waits to be killed.
// Kept in its own process because node-nim cleanup can hang a native thread.
import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import { connect } from "node:net";

console.log = (...args) => console.error(...args);

const step = (name) => console.error(`ticket: ${name} +${Date.now() - t0}ms`);
const t0 = Date.now();

// Can this machine open a TCP connection to NetEase IM's config server at all?
function probe(host, port) {
  const started = Date.now();
  const socket = connect({ host, port, timeout: 5000 });
  socket.once("connect", () => { step(`tcp ${host}:${port} ok in ${Date.now() - started}ms`); socket.destroy(); });
  socket.once("timeout", () => { step(`tcp ${host}:${port} timeout`); socket.destroy(); });
  socket.once("error", (e) => step(`tcp ${host}:${port} error ${e.code || e.message}`));
}

process.once("message", async (req) => {
  try {
    step("start");
    try { step(`dataDir has ${readdirSync(req.dataDir).length} entries`); } catch {}
    mkdirSync(req.dataDir, { recursive: true });
    const mod = await import("node-nim");
    step("sdk loaded");
    const nim = mod.default ?? mod;
    const client = new nim.NIMClient();
    const plugin = new nim.NIMPlugin();
    const config = { database_encrypt_key_: req.appKey, use_https_: true, sdk_log_level_: 6 };
    if (!client.init(req.appKey, req.dataDir + "/", "", config)) throw new Error("IM client init failed");
    step("client init ok");
    client.initEventHandlers();
    plugin.initEventHandlers();
    for (const ev of ["disconnect", "relogin", "kickout", "kickOtherClient", "multispotLogin"]) {
      client.on(ev, (...a) => step(`event ${ev} ${JSON.stringify(a).slice(0, 200)}`));
    }
    probe("lbs.netease.im", 443);
    for (const port of [8080, 443, 80]) probe("link.netease.im", port);
    let seen = 0;
    const tailSdkLog = () => {
      try {
        const dir = req.dataDir + "/log";
        const text = readdirSync(dir).sort().map((f) => readFileSync(`${dir}/${f}`, "latin1").replace(/\0/g, "")).join("\n");
        const lines = text.split("\n").filter((l) => /\[(net|connection|login|link)\]|login|connect|error|fail|link_count|SwitchLinkAddress|lbs|conf\.jsp/i.test(l));
        for (const l of lines.slice(seen)) if (!/account:/.test(l)) step(`sdk: ${l.slice(0, 220)}`);
        seen = lines.length;
      } catch {}
    };
    const poll = setInterval(() => {
      try { step(`login state=${client.getLoginState("")}`); } catch (e) { step(`login state error ${e.message}`); }
      tailSdkLog();
    }, 4000);
    process.once("exit", () => clearInterval(poll));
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
