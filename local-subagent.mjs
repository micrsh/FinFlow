// local-subagent.mjs
import fs from "node:fs";

const task = process.argv[2] || "summarize";
const input = fs.readFileSync(0, "utf8").slice(0, 2500); // đọc từ stdin, cắt gọn 2500 ký tự

const prompt = `Bạn là subagent hỗ trợ dev. Chỉ trả về JSON hợp lệ {"summary": string, "confident": boolean}.
Task=${task} (extract_errors | format_data | classify | snippet | commit_msg).
Nếu không chắc hoặc input thiếu ngữ cảnh, đặt confident=false.
Input:
${input}`;

const res = await fetch("http://localhost:11434/api/generate", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    model: "qwen2.5-coder:1.5b",
    prompt,
    stream: false,
    format: "json",
    keep_alive: "1m",
    options: { num_ctx: 2048, temperature: 0 },
  }),
});

if (!res.ok) {
  console.log(JSON.stringify({ summary: "", confident: false }));
  process.exit(0);
}

const data = await res.json();
console.log(data.response);