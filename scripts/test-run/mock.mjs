// Local stand-ins for the Claude API (streaming) and Resend (email) used in the test run.
import http from "node:http";
import fs from "node:fs";
const log = (...a) => fs.appendFileSync(new URL("./mock.log", import.meta.url).pathname, a.join(" ") + "\n");
let calls = 0;
http.createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    if (req.url.startsWith("/v1/messages")) {
      calls++;
      const j = JSON.parse(body);
      const prompt = j.messages[0].content;
      const name = (prompt.match(/Business name: (.*)/) || [])[1] || "Site";
      const refresh = prompt.includes("monthly refresh") || prompt.includes("current_site");
      log("CLAUDE", req.url, "model=" + j.model, "fallbacks=" + JSON.stringify(j.fallbacks), "effort=" + j.output_config?.effort, refresh ? "refresh" : "build", name);
      const html = `<!DOCTYPE html><html><head><title>${name}</title></head><body><h1>${name}</h1><p>${refresh ? "Refreshed version " + calls : "First version"}</p><p>[Your phone number]</p><footer>© ${name}</footer></body></html>`;
      res.writeHead(200, { "content-type": "text/event-stream", "request-id": "req_mock" });
      const ev = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
      ev("message_start", { message: { id: "msg_mock" + calls, type: "message", role: "assistant", model: j.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 100, output_tokens: 0 } } });
      ev("content_block_start", { index: 0, content_block: { type: "text", text: "" } });
      ev("content_block_delta", { index: 0, delta: { type: "text_delta", text: "Here is the site:\n" + html } });
      ev("content_block_stop", { index: 0 });
      ev("message_delta", { delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 200 } });
      ev("message_stop", {});
      return res.end();
    }
    if (req.url === "/emails") {
      const j = JSON.parse(body);
      log("EMAIL to=" + j.to, "subject=" + JSON.stringify(j.subject), "html=" + JSON.stringify(j.html).slice(0, 400));
      res.writeHead(200, { "content-type": "application/json" });
      return res.end(JSON.stringify({ id: "email_mock" }));
    }
    res.writeHead(404); res.end();
  });
}).listen(4010, () => log("mock up"));
