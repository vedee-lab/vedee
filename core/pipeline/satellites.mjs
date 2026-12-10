/* global process */
// Vedee in the middle, AI platforms around it as satellites (docs/plan/providers.md).
//
// Vedee keeps what is done and whether it passes: the work order, the schema, the laws, the machine checks, the
// lock and the owner's two gates. A satellite (Claude, ChatGPT, Gemini, Grok, Antigravity, Muse…) decides how
// it does the work. This module describes both sides in data, so any agent can read them:
//   - PHASE_INFO: for each phase, who makes it, who accepts it, what it writes and what it needs from the machine;
//   - probeEnvironment(): what this machine has, what each missing thing stops, and what Vedee does instead.
// `vedee doctor` and `vedee next` print them; neither changes a project.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { backend } from "./llm.mjs";
import { commandLine } from "./command.mjs";
import { corePath } from "./paths.mjs";
import { detectImageTool, loadImageTools } from "./imagegen.mjs";

/**
 * Each phase in pipeline order. `maker` and `acceptor` are roles (glossary.md); "code" is Vedee's own code,
 * "machine" its machine checks, "owner" the owner's gate. `needs` names capabilities from probeEnvironment().
 * `satellite` says whether the making may one day be done by an outside platform through `vedee submit`
 * (voice, render and the checks never are: they must come out the same every time).
 */
const ROLES = JSON.parse(fs.readFileSync(corePath("roles.json"), "utf8"));
/** The agent that makes a phase (core/roles.json): the first call of the phase made by a maker, else its first call; "code" when no call is made. */
const makerOf = (phase) => {
  const calls = Object.values(ROLES.calls).filter((c) => c.phase === phase);
  return (calls.find((c) => c.role === "maker") ?? calls[0])?.agent ?? "code";
};
/** The schema of the file a phase writes, from core/roles.json (null when it has none). */
const fileSchemaOf = (phase) => ROLES.phases[phase].fileSchema ?? null;
export const PHASE_INFO = {
  brief: { maker: makerOf("brief"), acceptor: "machine", deliverable: "brief của video", output: "1-brief.json", schema: fileSchemaOf("brief"), needs: ["llm"], satellite: true },
  angle: { maker: makerOf("angle"), acceptor: "owner", deliverable: "các góc kể để chủ kênh chọn", output: "2-angles.json", schema: fileSchemaOf("angle"), needs: ["llm"], satellite: true },
  research: { maker: makerOf("research"), acceptor: "editor", deliverable: "câu hỏi, nguồn, dữ kiện, khoảng trống", output: "3-research.json", schema: fileSchemaOf("research"), needs: ["llm"], satellite: true },
  verify: { maker: makerOf("verify"), acceptor: "machine", deliverable: "đối chiếu từng dữ kiện với nguồn", output: "3-verification.json", schema: fileSchemaOf("verify"), needs: ["llm"], satellite: true },
  script: { maker: makerOf("script"), acceptor: "editor", deliverable: "kịch bản lời đọc", output: "4-script.json", schema: fileSchemaOf("script"), needs: ["llm"], satellite: true },
  direction: { maker: makerOf("direction"), acceptor: "machine", deliverable: "định hướng hình và tiếng của video", output: "5-direction.json", schema: fileSchemaOf("direction"), needs: ["llm"], satellite: true },
  storyboard: { maker: makerOf("storyboard"), acceptor: "director", deliverable: "storyboard và danh sách minh hoạ", output: "6-storyboard.json", schema: fileSchemaOf("storyboard"), needs: ["llm"], satellite: true },
  art: { maker: makerOf("art"), acceptor: "director", deliverable: "minh hoạ, phông cảnh, nền", output: "art/manifest.json", schema: fileSchemaOf("art"), needs: ["llm", "image-tool"], satellite: true },
  sound: { maker: makerOf("sound"), acceptor: "machine", deliverable: "số đo; tai chủ kênh ở cổng video", output: "music.json", schema: fileSchemaOf("sound"), needs: ["llm", "python"], satellite: true },
  voice: { maker: makerOf("voice"), acceptor: "machine", deliverable: "giọng đọc và mốc thời gian từng chữ", output: "timeline.json", schema: fileSchemaOf("voice"), needs: ["python"], satellite: false },
  render: { maker: makerOf("render"), acceptor: "machine", deliverable: "video, bài đăng, phụ đề", output: "out/<id>.mp4", schema: fileSchemaOf("render"), needs: ["ffmpeg"], satellite: false },
  review: { maker: makerOf("review"), acceptor: "owner", deliverable: "nghiệm thu video và chọn ảnh bìa", output: "review.json", schema: fileSchemaOf("review"), needs: ["llm"], satellite: true },
};

/** Where Vedee looks for the Python that has VieNeu, in order. */
export const pythonCandidates = (workspace, coreRoot, platform = process.platform) => {
  // A venv keeps its Python in bin/ on Linux and macOS, in Scripts\ on Windows.
  const inVenv = (venv) => (platform === "win32" ? path.join(venv, "Scripts", "python.exe") : path.join(venv, "bin", "python"));
  return [process.env.VEDEE_PYTHON, inVenv(path.join(workspace, ".venv")), inVenv(path.join(coreRoot, ".venv")), inVenv(path.join(coreRoot, "../.venv-vieneu"))].filter(Boolean);
};

const runs = (cmd, args, timeout = 20000) => {
  try {
    return spawnSync(cmd, args, { stdio: "ignore", timeout }).status === 0;
  } catch {
    return false;
  }
};

const phasesNeeding = (cap) => Object.entries(PHASE_INFO).filter(([, p]) => p.needs.includes(cap)).map(([name]) => name);

/**
 * What this machine offers Vedee. Each entry: key, ok, what was found, the phases that need it, how to get it
 * (`fix`) and what Vedee does without it (`fallback`, null when the phases cannot run at all).
 * `probe` replaces the real look-ups in tests.
 */
export function probeEnvironment({ workspace, coreRoot, probe = {} }) {
  // backend() names the way Vedee would try; it is usable only if that way is really there (VEDEE_LLM can force
  // one that is not).
  const llm = probe.llm !== undefined ? probe.llm : (() => {
    try {
      const b = backend();
      // host: the agent driving Vedee answers every ask itself (docs/plan/host-mode.md 6.3); nothing to look for here.
      if (b === "host") return b;
      if (b === "api") return process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN ? b : null;
      return runs(...commandLine("claude", ["--version"])) ? b : null;
    } catch {
      return null;
    }
  })();
  const imageTool = probe.image !== undefined ? (probe.image ? { name: probe.image } : null) : detectImageTool(workspace);
  const image = imageTool?.name ?? null;
  const configuredImage = loadImageTools(workspace).map((t) => t.name);
  const python = probe.python !== undefined ? probe.python : pythonCandidates(workspace, coreRoot).find((c) => fs.existsSync(c)) ?? null;
  const vieneu = probe.vieneu ?? (python ? runs(python, ["-c", "import vieneu"], 60000) : false);
  const ffmpeg = probe.ffmpeg ?? runs("ffmpeg", ["-version"]);
  const hfCache = hfHubCache();
  const missingModels = probe.missingModels ?? VOICE_MODELS.filter((m) => !fs.existsSync(path.join(hfCache, `models--${m.replace("/", "--")}`)));
  const freeGb = probe.freeGb !== undefined ? probe.freeGb : freeGbOf(workspace);
  const channels = fs.existsSync(path.join(workspace, "channels")) ? fs.readdirSync(path.join(workspace, "channels")).filter((c) => fs.existsSync(path.join(workspace, "channels", c, "channel.json"))) : [];

  return [
    {
      key: "workspace",
      ok: channels.length > 0,
      found: channels.length ? `kênh: ${channels.join(", ")}` : `không có kênh nào trong ${path.join(workspace, "channels")}`,
      neededBy: Object.keys(PHASE_INFO),
      fix: "Tạo workspace bằng `vedee init <thư mục>`, hoặc đặt VEDEE_WORKSPACE trỏ tới workspace có sẵn.",
      fallback: null,
    },
    {
      key: "llm",
      ok: Boolean(llm),
      found: llm === "host" ? "chủ nhà tự trả lời từng lần hỏi (provider host: phiếu ở work/asks, nộp bằng vedee answer)" : llm ? `Claude qua ${llm === "cli" ? "Claude CLI (claude -p)" : "Claude API (ANTHROPIC_API_KEY)"}` : "không gọi được Claude",
      neededBy: phasesNeeding("llm"),
      fix: "Cài và đăng nhập Claude CLI (`claude`), hoặc đặt ANTHROPIC_API_KEY. Có thể ép bằng VEDEE_LLM=cli|api.",
      fallback: null,
    },
    {
      key: "image-tool",
      ok: Boolean(image),
      found: image ? (imageTool.satellite ? `vệ tinh vẽ ảnh: ${image} (kéo: vedee next, vedee submit; chờ tối đa ${imageTool.waitMinutes ?? 30} phút)` : `công cụ ảnh: ${image}`) : `không có công cụ ảnh nào chạy được${configuredImage.length ? ` (đã khai báo: ${configuredImage.join(", ")})` : " (vedee.tools.json chưa khai báo)"}`,
      neededBy: phasesNeeding("image-tool"),
      fix: "Khai báo một công cụ tạo ảnh có dòng lệnh trong vedee.tools.json (docs/reference/raster-images.md), rồi chạy `vedee tools test`.",
      fallback: 'Minh hoạ "raster" được vẽ bằng vector; video vẫn làm được.',
    },
    {
      key: "python",
      ok: Boolean(python && vieneu),
      found: python ? `${python}${vieneu ? " (có VieNeu)" : " (thiếu VieNeu)"}` : "không tìm thấy Python có VieNeu",
      neededBy: phasesNeeding("python"),
      fix: "Tạo .venv từ core/pipeline/requirements.txt trong workspace hoặc trong Vedee, hoặc đặt VEDEE_PYTHON.",
      fallback: null,
    },
    {
      key: "ffmpeg",
      ok: ffmpeg,
      found: ffmpeg ? "có ffmpeg" : "không có ffmpeg",
      neededBy: phasesNeeding("ffmpeg"),
      fix: "Cài ffmpeg (ví dụ `apt install ffmpeg` hoặc `brew install ffmpeg`).",
      fallback: null,
    },
    {
      key: "voice-models",
      ok: missingModels.length === 0,
      found: missingModels.length ? `chưa tải: ${missingModels.join(", ")}` : "đã tải các mô hình giọng đọc và căn chữ",
      neededBy: ["voice"],
      fix: `Chạy \`vedee voice\` một lần khi có mạng; mô hình được lưu ở ${hfCache}.`,
      fallback: `Lần chạy voice đầu tiên tự tải về (khoảng ${VOICE_MODELS_GB} GB, cần mạng).`,
    },
    {
      key: "disk",
      ok: freeGb === null || freeGb >= MIN_FREE_GB,
      found: freeGb === null ? "không đọc được dung lượng trống" : `còn trống ${freeGb.toFixed(1)} GB`,
      neededBy: ["voice", "render"],
      fix: `Giải phóng ổ đĩa của workspace tới ít nhất ${MIN_FREE_GB} GB trống (mô hình giọng đọc, khung hình khi dựng, video).`,
      fallback: null,
    },
  ];
}

// The models voice.py loads: VieNeu (with its audio tokenizer) and faster-whisper "small" for word timings.
const VOICE_MODELS = ["pnnbao-ump/VieNeu-TTS-v3-Turbo", "OpenMOSS-Team/MOSS-Audio-Tokenizer-Nano-ONNX", "Systran/faster-whisper-small"];
const VOICE_MODELS_GB = 1;
const MIN_FREE_GB = 3;

/** Where Hugging Face keeps downloaded models (its own rules: HF_HUB_CACHE, else HF_HOME/hub, else ~/.cache). */
const hfHubCache = () => process.env.HF_HUB_CACHE || path.join(process.env.HF_HOME || path.join(os.homedir(), ".cache", "huggingface"), "hub");

const freeGbOf = (dir) => {
  try {
    const s = fs.statfsSync(dir);
    return (s.bavail * s.bsize) / 1024 ** 3;
  } catch {
    return null;
  }
};
