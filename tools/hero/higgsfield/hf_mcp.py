#!/usr/bin/env python3
"""Minimalny klient MCP Higgsfield przez HTTP (JSON-RPC + SSE), token z `higgsfield auth token`.

Użycie:
  hf_mcp.py list                      # narzędzia: nazwa + opis + wymagane pola
  hf_mcp.py schema <tool>             # pełny inputSchema narzędzia (JSON)
  hf_mcp.py call <tool> '<json args>' # wywołanie; drukuje treść wyniku (tekst), zapisuje pełny JSON do out/<ts>.json
  hf_mcp.py prompt <preset>           # get_preset_instructions skrót
Token nigdy nie jest drukowany.
"""
import json, os, subprocess, sys, time, urllib.request

URL = "https://mcp.higgsfield.ai/mcp"
OUT = os.path.join(os.path.expanduser("~/Pictures/Made4_web/generated"), "mcp_out")
os.makedirs(OUT, exist_ok=True)


def token():
    """HF_TOKEN_FROM=claude → token OAuth MCP zapisany przez Claude Code (/mcp Authenticate); inaczej token CLI."""
    if os.environ.get("HF_TOKEN_FROM") == "claude":
        cred = json.load(open(os.path.expanduser("~/.claude/.credentials.json")))
        for k, v in (cred.get("mcpOAuth") or {}).items():
            if k.lower().startswith("higgsfield") and v.get("accessToken"):
                return v["accessToken"]
        raise SystemExit("brak tokenu MCP higgsfield w ~/.claude/.credentials.json")
    return subprocess.run(["higgsfield", "auth", "token"], capture_output=True, text=True).stdout.strip()


def rpc(method, params, _id=1):
    body = json.dumps({"jsonrpc": "2.0", "id": _id, "method": method, "params": params}).encode()
    req = urllib.request.Request(URL, data=body, method="POST", headers={
        "Authorization": f"Bearer {token()}", "Content-Type": "application/json",
        "Accept": "application/json, text/event-stream"})
    with urllib.request.urlopen(req, timeout=600) as r:
        raw = r.read().decode()
    # SSE: linie "data: {...}" albo czysty JSON
    msgs = []
    for line in raw.splitlines():
        if line.startswith("data:"):
            try:
                msgs.append(json.loads(line[5:].strip()))
            except json.JSONDecodeError:
                pass
    if not msgs:
        try:
            msgs = [json.loads(raw)]
        except json.JSONDecodeError:
            return {"raw": raw[:2000]}
    return msgs[-1]


def init():
    rpc("initialize", {"protocolVersion": "2025-06-18", "capabilities": {},
                       "clientInfo": {"name": "tunnel-lab", "version": "1"}})


def tools():
    init()
    res = rpc("tools/list", {})
    return res.get("result", {}).get("tools", []), res


def call(name, args):
    init()
    res = rpc("tools/call", {"name": name, "arguments": args}, _id=2)
    ts = time.strftime("%H%M%S")
    path = os.path.join(OUT, f"{ts}-{name}.json")
    with open(path, "w") as f:
        json.dump(res, f, indent=1, ensure_ascii=False)
    return res, path


def content_text(res):
    out = []
    for c in res.get("result", {}).get("content", []):
        if c.get("type") == "text":
            out.append(c["text"])
        else:
            out.append(f"<{c.get('type')}>")
    if "error" in res:
        out.append("ERROR: " + json.dumps(res["error"], ensure_ascii=False))
    return "\n".join(out)


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "list"
    if cmd == "list":
        ts, _ = tools()
        for t in ts:
            req = t.get("inputSchema", {}).get("required", [])
            print(f"- {t['name']}  req={req}\n    {t.get('description','')[:300].replace(chr(10),' ')}")
    elif cmd == "schema":
        ts, _ = tools()
        for t in ts:
            if t["name"] == sys.argv[2]:
                print(json.dumps(t.get("inputSchema"), indent=1, ensure_ascii=False)[:6000])
    elif cmd == "call":
        res, path = call(sys.argv[2], json.loads(sys.argv[3]) if len(sys.argv) > 3 else {})
        txt = content_text(res)
        print(txt[:int(os.environ.get("HF_MAX", "4000"))])
        print(f"[pełny wynik: {path}]")
    elif cmd == "prompt":
        res, path = call("get_preset_instructions", {"preset": sys.argv[2]})
        print(content_text(res)[:int(os.environ.get("HF_MAX", "6000"))])
