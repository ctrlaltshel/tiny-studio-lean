#!/usr/bin/env python3
"""Static + local-server checks for Tiny Studio. Standard library only.

    python tests/verify_static.py              # all checks (uses headless Chrome/Edge if found)
    python tests/verify_static.py --no-browser # skip the headless browser runs

Checks:
  1. Every required HTML/CSS/JS file exists.
  2. index.html: viewport meta, relative paths only, every linked file exists, no external CDNs.
  3. JS: balanced brackets/strings/templates/comments, every relative import resolves and every
     named import is really exported by the target module.
  4. CSS: balanced braces, 60px tap-target rule, touch-action rules, no absolute url()s.
  5. Service worker cache list points at real files.
  6. Serves the repo on localhost (under a /tiny-studio-lean/ sub-path like GitHub Pages) and fetches every file.
  7. If Chrome or Edge is installed: runs tests/browser.html (the same suite as node --test) and
     tests/ui-smoke.html (clicks through all 11 milestones at 390x844) headlessly.
"""
from __future__ import annotations

import functools
import http.server
import os
import re
import shutil
import socketserver
import subprocess
import sys
import tempfile
import threading
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SUBPATH = "/tiny-studio-lean/"

REQUIRED = [
    "index.html", "styles.css", "sw.js", "manifest.webmanifest", "assets/icon.svg",
    "src/app.js", "src/audio.js", "src/content.js", "src/engine.js", "src/game.js", "src/render.js",
    "src/speech.js", "src/state.js", "src/storage.js", "src/testers.js", "src/ui.js",
    "tests/run-tests.mjs", "tests/suite.mjs", "tests/browser.html", "tests/browser-runner.mjs", "tests/ui-smoke.html", "tests/ui-smoke.mjs",
]

failures: list[str] = []
passes = 0


def check(cond: bool, msg: str) -> bool:
    global passes
    if cond:
        passes += 1
    else:
        failures.append(msg)
        print(f"  FAIL {msg}")
    return cond


def section(title: str) -> None:
    print(f"\n== {title}")


# ---------------------------------------------------------------- JS scanning

def strip_js(src: str, name: str) -> tuple[str, list[str]]:
    """Remove comments/strings/templates/regexes, return code skeleton + errors (bracket balance)."""
    out = []
    errors = []
    stack: list[tuple[str, int]] = []
    i, n, line = 0, len(src), 1
    pairs = {")": "(", "]": "[", "}": "{"}
    tmpl_depth: list[int] = []  # brace depth at which a template ${ was opened
    last_sig = ""  # last significant char, to tell regex from division

    def read_template(i: int) -> int:
        nonlocal line
        # i points just after the opening backtick (or after a closing } of ${})
        while i < n:
            c = src[i]
            if c == "\n":
                line += 1
            if c == "\\":
                i += 2
                continue
            if c == "`":
                return i + 1
            if c == "$" and i + 1 < n and src[i + 1] == "{":
                stack.append(("{", line))
                tmpl_depth.append(len(stack))
                out.append("${")
                return -(i + 2)  # negative: resume code at this index inside a template expression
            i += 1
        errors.append(f"{name}: unterminated template literal")
        return n

    while i < n:
        c = src[i]
        nxt = src[i + 1] if i + 1 < n else ""
        if c == "\n":
            line += 1
            out.append(c)
            i += 1
            continue
        if c == "/" and nxt == "/":
            j = src.find("\n", i)
            i = n if j < 0 else j
            continue
        if c == "/" and nxt == "*":
            j = src.find("*/", i + 2)
            if j < 0:
                errors.append(f"{name}:{line}: unterminated block comment")
                break
            line += src.count("\n", i, j)
            i = j + 2
            continue
        if c in "'\"":
            j = i + 1
            while j < n and src[j] != c:
                if src[j] == "\\":
                    j += 1
                elif src[j] == "\n":
                    errors.append(f"{name}:{line}: newline in string")
                    break
                j += 1
            out.append('""')
            i = j + 1
            last_sig = '"'
            continue
        if c == "`":
            r = read_template(i + 1)
            if r < 0:
                i = -r
            else:
                i = r
                out.append("``")
            last_sig = "`"
            continue
        if c == "/" and (last_sig == "" or last_sig in "(,=:[!&|?{};+-*%<>~^" or re.search(r"\b(return|typeof|case|in|of|delete|void|new)\s*$", "".join(out[-12:]))):
            # regex literal
            j = i + 1
            in_class = False
            while j < n:
                ch = src[j]
                if ch == "\\":
                    j += 2
                    continue
                if ch == "[":
                    in_class = True
                elif ch == "]":
                    in_class = False
                elif ch == "/" and not in_class:
                    break
                elif ch == "\n":
                    errors.append(f"{name}:{line}: unterminated regex")
                    break
                j += 1
            j += 1
            while j < n and src[j].isalpha():
                j += 1
            out.append("/r/")
            i = j
            last_sig = "r"
            continue
        if c in "([{":
            stack.append((c, line))
        elif c in ")]}":
            if not stack or stack[-1][0] != pairs[c]:
                errors.append(f"{name}:{line}: unexpected '{c}'")
                return "".join(out), errors
            stack.pop()
            if c == "}" and tmpl_depth and tmpl_depth[-1] == len(stack) + 1:
                tmpl_depth.pop()
                out.append("}")
                r = read_template(i + 1)
                if r < 0:
                    i = -r
                else:
                    i = r
                    out.append("`")
                last_sig = "`"
                continue
        out.append(c)
        if not c.isspace():
            last_sig = c
        i += 1
    for ch, ln in stack:
        errors.append(f"{name}:{ln}: unclosed '{ch}'")
    return "".join(out), errors


IMPORT_RE = re.compile(r"""(?:^|[;\n])\s*(import|export)\s+([^'";]*?)\s*from\s*['"]([^'"]+)['"]""", re.S)
SIDE_IMPORT_RE = re.compile(r"""(?:^|[;\n])\s*import\s*['"]([^'"]+)['"]""")


def exported_names(src: str) -> set[str]:
    names = set(re.findall(r"export\s+(?:async\s+)?(?:function\*?|const|let|var|class)\s+([A-Za-z_$][\w$]*)", src))
    for block in re.findall(r"export\s*\{([^}]*)\}", src):
        for part in block.split(","):
            part = part.strip()
            if not part:
                continue
            names.add(part.split(" as ")[-1].strip())
    if re.search(r"export\s+default", src):
        names.add("default")
    return names


def check_js_modules() -> None:
    section("JavaScript modules")
    files = sorted(list((ROOT / "src").glob("*.js")) + list((ROOT / "tests").glob("*.mjs")) + [ROOT / "sw.js"])
    for f in files:
        src = f.read_text(encoding="utf-8")
        rel = f.relative_to(ROOT).as_posix()
        _, errs = strip_js(src, rel)
        check(not errs, f"{rel}: syntax structure OK" if not errs else "; ".join(errs[:3]))
        check("http://" not in src and "https://" not in src or rel.startswith("tests/"), f"{rel}: no external URLs")
        for kind, what, spec in IMPORT_RE.findall(src):
            if spec.startswith("node:"):
                continue
            check(spec.startswith("./") or spec.startswith("../"), f"{rel}: import '{spec}' is relative")
            target = (f.parent / spec).resolve()
            if not check(target.exists(), f"{rel}: import '{spec}' resolves"):
                continue
            m = re.search(r"\{([^}]*)\}", what)
            if m:
                exp = exported_names(target.read_text(encoding="utf-8"))
                for part in m.group(1).split(","):
                    nm = part.strip().split(" as ")[0].strip()
                    if nm:
                        check(nm in exp, f"{rel}: '{nm}' is exported by {spec}")
        for spec in SIDE_IMPORT_RE.findall(src):
            check((f.parent / spec).resolve().exists(), f"{rel}: side-effect import '{spec}' resolves")
        if f.parent.name == "src":
            check("require(" not in src, f"{rel}: pure ES module (no require)")


# ---------------------------------------------------------------- HTML / CSS

def check_html() -> None:
    section("HTML")
    for html_name in ["index.html", "tests/browser.html", "tests/ui-smoke.html"]:
        f = ROOT / html_name
        html = f.read_text(encoding="utf-8")
        check(html.lstrip().lower().startswith("<!doctype html>"), f"{html_name}: doctype")
        refs = re.findall(r"""(?:src|href)\s*=\s*["']([^"']+)["']""", html)
        for ref in refs:
            if ref.startswith("#") or ref.startswith("data:"):
                continue
            check(not ref.startswith("/"), f"{html_name}: '{ref}' is not an absolute / path")
            check(not re.match(r"^[a-z]+://", ref), f"{html_name}: '{ref}' is not an external URL")
            path = ref.split("?")[0].split("#")[0]
            check((f.parent / path).resolve().exists(), f"{html_name}: '{ref}' exists")
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    vp = re.search(r'<meta name="viewport" content="([^"]+)"', html)
    check(bool(vp), "index.html: viewport meta present")
    if vp:
        for part in ["width=device-width", "initial-scale=1", "viewport-fit=cover"]:
            check(part in vp.group(1), f"viewport has {part}")
    check('type="module"' in html, "index.html loads app as an ES module")
    check("<title>Tiny Studio</title>" in html, "title is Tiny Studio")
    for bad in ["googletagmanager", "google-analytics", "cdn.", "unpkg", "jsdelivr", "adsbygoogle"]:
        check(bad not in html, f"index.html: no {bad}")


def check_css() -> None:
    section("CSS")
    css = (ROOT / "styles.css").read_text(encoding="utf-8")
    body = re.sub(r"/\*.*?\*/", "", css, flags=re.S)
    check(body.count("{") == body.count("}"), "styles.css: braces balanced")
    check("--tap: 60px" in body, "styles.css: 60px tap size token")
    check(re.search(r"min-height:\s*var\(--tap\)", body) is not None, "styles.css: min-height uses tap token")
    check(re.search(r"min-width:\s*var\(--tap\)", body) is not None, "styles.css: min-width uses tap token")
    check("touch-action: manipulation" in body, "styles.css: touch-action manipulation")
    check("touch-action: none" in body, "styles.css: touch-action none on game")
    check("overflow-x: hidden" in body, "styles.css: no horizontal overflow")
    phone = re.search(r"\.phone\s*\{([^}]*)\}", body)
    check(bool(phone) and "overflow: hidden" not in phone.group(1), "styles.css: .phone never clips the 60px wireframe hit areas")
    wb = re.search(r"\.wbox::after\s*\{([^}]*)\}", body)
    check(bool(wb) and "max(100%, 60px)" in wb.group(1), "styles.css: wireframe boxes have a 60px hit area")
    for u in re.findall(r"url\(([^)]+)\)", body):
        check(not u.strip("'\" ").startswith("/"), f"styles.css: url({u}) is relative")


def check_files() -> None:
    section("Files")
    for r in REQUIRED:
        check((ROOT / r).exists(), f"{r} exists")
    sw = (ROOT / "sw.js").read_text(encoding="utf-8")
    for path in re.findall(r"'(\./[^']*)'", sw):
        target = ROOT / (path[2:] or "index.html")
        check(target.exists(), f"sw.js caches existing file {path}")
    listed = set(re.findall(r"'\./(src/[^']+)'", sw))
    for f in (ROOT / "src").glob("*.js"):
        check(f"src/{f.name}" in listed, f"sw.js caches src/{f.name}")
    check(not (ROOT / "node_modules").exists(), "no node_modules (zero dependencies)")
    # The service worker shares Cache Storage with every other app on the Pages origin.
    check(re.search(r"const PREFIX = 'tiny-studio-lean-'", sw) is not None, "sw.js: caches use the tiny-studio-lean- prefix")
    check("const CACHE = `${PREFIX}" in sw, "sw.js: cache name starts with the prefix")
    act = re.search(r"addEventListener\('activate'.*?\n\}\);", sw, re.S)
    check(bool(act) and "k.startsWith(PREFIX) && k !== CACHE" in act.group(0), "sw.js: activate only deletes this app's own old caches")
    # Tests must never wipe a kid's saved project.
    smoke = (ROOT / "tests/ui-smoke.mjs").read_text(encoding="utf-8")
    check("localStorage.clear(" not in smoke, "ui-smoke.mjs: never calls localStorage.clear()")
    check(re.search(r"localStorage\.removeItem\((?!SMOKE_KEY\))", smoke) is None, "ui-smoke.mjs: only removes its own SMOKE_KEY")
    check("?smoke=" in smoke, "ui-smoke.mjs: loads the app in smoke mode (its own storage key)")
    pages = (ROOT / ".github/workflows/pages.yml").read_text(encoding="utf-8")
    check("--exclude tests" in pages, "pages.yml: tests/ is not published to GitHub Pages")
    pkg_path = ROOT / "package.json"
    if pkg_path.exists():
        import json
        pkg = json.loads(pkg_path.read_text(encoding="utf-8"))
        check("build" not in pkg.get("scripts", {}), "package.json has no build script (pages.yml publishes files via rsync)")
        check(not pkg.get("dependencies") and not pkg.get("devDependencies"), "package.json has zero dependencies")
        check(pkg.get("type") == "module", "package.json marks .js files as ES modules for Node")


# ---------------------------------------------------------------- server + browser

class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".html": "text/html",
        ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json", "": "application/octet-stream",
    }

    def translate_path(self, path: str) -> str:
        # Serve the repo under /tiny-studio-lean/ exactly like GitHub Pages does.
        if path.startswith(SUBPATH):
            path = "/" + path[len(SUBPATH):]
        else:
            return str(ROOT / "__not_found__")
        return super().translate_path(path)

    def log_message(self, *args) -> None:  # quiet
        pass


def serve() -> tuple[socketserver.TCPServer, int]:
    handler = functools.partial(Handler, directory=str(ROOT))
    httpd = socketserver.ThreadingTCPServer(("127.0.0.1", 0), handler)
    httpd.daemon_threads = True
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, httpd.server_address[1]


def check_server(port: int) -> None:
    section(f"Local server at http://127.0.0.1:{port}{SUBPATH}")
    base = f"http://127.0.0.1:{port}{SUBPATH}"
    for r in [x for x in REQUIRED] + [""]:
        try:
            with urllib.request.urlopen(base + r, timeout=10) as resp:
                ok = resp.status == 200
                ctype = resp.headers.get("Content-Type", "")
                data = resp.read()
        except Exception as e:  # noqa: BLE001
            check(False, f"GET {r or '/'}: {e}")
            continue
        check(ok and len(data) > 0, f"GET {SUBPATH}{r} -> 200")
        if r.endswith((".js", ".mjs")):
            check("javascript" in ctype, f"{r} served as JavaScript ({ctype})")
    try:
        urllib.request.urlopen(f"http://127.0.0.1:{port}/src/app.js", timeout=5)
        check(False, "root-absolute /src/app.js should NOT exist on the Pages sub-path")
    except Exception:  # noqa: BLE001
        check(True, "root-absolute paths are not served (sub-path safe)")


def find_browser() -> str | None:
    env = os.environ.get("CHROME_PATH")
    if env and Path(env).exists():
        return env
    candidates = [
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    ]
    for c in candidates:
        if Path(c).exists():
            return c
    for name in ["google-chrome", "chromium", "chromium-browser", "chrome", "msedge"]:
        p = shutil.which(name)
        if p:
            return p
    return None


def dump_dom(browser: str, url: str, budget_ms: int = 60000, size: str = "390,844") -> str:
    with tempfile.TemporaryDirectory() as profile:
        cmd = [
            browser, "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
            "--disable-extensions", "--mute-audio", f"--user-data-dir={profile}", f"--window-size={size}",
            f"--virtual-time-budget={budget_ms}", "--run-all-compositor-stages-before-draw", "--dump-dom", url,
        ]
        res = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=180)
        return res.stdout


def check_browser(port: int) -> None:
    browser = find_browser()
    section("Headless browser")
    if not browser:
        print("  (no Chrome/Edge found; skipping. Run `node --test tests/run-tests.mjs` for the unit suite.)")
        return
    print(f"  using {browser}")
    base = f"http://127.0.0.1:{port}{SUBPATH}"

    dom = dump_dom(browser, base + "tests/browser.html")
    m = re.search(r"RESULT pass=(\d+) fail=(\d+) total=(\d+)", dom)
    if check(bool(m), "unit suite ran in the browser"):
        p, f, t = map(int, m.groups())
        print(f"  unit suite: {p}/{t} passed")
        for fail in re.findall(r'<li class="fail">(.*?)</li>', dom, re.S):
            print("   ", fail.replace("&gt;", ">").replace("&lt;", "<").replace("&amp;", "&").strip()[:600])
        check(f == 0 and p == t and t > 0, f"unit suite: {f} failing test(s)")

    dom = dump_dom(browser, base + "index.html", 5000)
    check('data-booted="true"' in dom, "index.html boots on the Pages sub-path")
    check(dom.count('class="ms') == 11, "timeline shows 11 milestones")

    dom = dump_dom(browser, base + "tests/ui-smoke.html", 120000)
    m = re.search(r"SMOKE pass=(\d+) fail=(\d+)", dom)
    if check(bool(m), "UI smoke test ran"):
        p, f = map(int, m.groups())
        print(f"  UI smoke: {p} checks passed, {f} failed")
        for fail in re.findall(r'<li class="fail">(.*?)</li>', dom, re.S):
            print("   ", fail.replace("&gt;", ">").replace("&lt;", "<").replace("&amp;", "&").strip()[:400])
        check(f == 0 and p > 0, f"UI smoke: {f} failing check(s)")


def main() -> int:
    no_browser = "--no-browser" in sys.argv
    print(f"Tiny Studio static verification ({ROOT})")
    check_files()
    check_html()
    check_css()
    check_js_modules()
    httpd, port = serve()
    try:
        check_server(port)
        if not no_browser:
            check_browser(port)
    finally:
        httpd.shutdown()
    print(f"\n{passes} checks passed, {len(failures)} failed")
    if failures:
        print("Failures:")
        for f in failures:
            print(f"  - {f}")
        return 1
    print("ALL CHECKS PASSED")
    return 0


if __name__ == "__main__":
    sys.exit(main())
