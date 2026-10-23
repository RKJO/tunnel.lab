"""Wgrywa lokalne pliki do Higgsfield przez MCP (media_upload → PUT → media_confirm). Drukuje: plik → media_id."""
import sys, os, re, json, urllib.request, mimetypes
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import hf_mcp
paths = sys.argv[1:]
files = [{"filename": os.path.basename(p), "content_type": mimetypes.guess_type(p)[0] or "application/octet-stream"} for p in paths]
res, _ = hf_mcp.call("media_upload", {"method": "upload_url", "files": files})
txt = hf_mcp.content_text(res)
# format tekstowy: "- <media_id>: ... -H "Content-Type: <ct>" --data-binary @<name> '<url>'"
pat = re.compile(r"-\s*([0-9a-f-]{36}):.*?Content-Type:\s*([^\"]+)\".*?--data-binary\s+@(\S+)\s+'([^']+)'", re.S)
found = pat.findall(txt)
if not found:
    print("nie rozpoznano odpowiedzi media_upload:", txt[:600]); sys.exit(1)
byname = {os.path.basename(p): p for p in paths}
ids = {"image": [], "video": []}
for mid, ct, name, url in found:
    p = byname.get(name)
    if not p: print("brak pliku dla", name); continue
    data = open(p, "rb").read()
    req = urllib.request.Request(url, data=data, method="PUT", headers={"Content-Type": ct.strip(), "If-None-Match": "*", "User-Agent": "curl/8.5.0"})
    try:
        with urllib.request.urlopen(req, timeout=900) as r:
            st = r.status
    except urllib.error.HTTPError as e:
        print("PUT", name, e.code, e.read().decode()[:300]); continue
    kind = "video" if ct.strip().startswith("video") else "image"
    ids[kind].append(mid)
    print(f"{name} → {mid} (PUT {st}, {len(data)//1024} kB)")
for kind, lst in ids.items():
    if lst:
        res, _ = hf_mcp.call("media_confirm", {"type": kind, "media_ids": lst})
        print("confirm", kind, hf_mcp.content_text(res)[:400].replace("\n", " "))
json.dump(ids, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "mcp_out", "last_upload_ids.json"), "w"))
