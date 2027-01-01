# AutoStop regression checks

Use one unpacked Chrome extension at a time (old or new). Enable AutoStop on all sites, enable the red overlay, and disable the minimum-size option. From the repository root:

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory tests
```

Open <http://127.0.0.1:8000/autostop-regression.html> and perform the three checks. Reload between builds. Load unpacked `dist/chrome-autostop-before-edge-fix` for the preserved before build, and `dist/chrome` for the fixed build; disable the other extension first. The HTML file is self-contained with an embedded, generated silent video; no third-party assets are requested. File URLs are also supported when the extension has file access.

| Scenario | Previous AutoStop | Fixed AutoStop |
| --- | --- | --- |
| A explicitly released, B added | A paused/reset | A keeps playing, B blocked |
| Open shadow root attached to connected host after initialization | Video plays | Video blocked |
| A's media source replaced | Reinitializes players | A's new resource blocked independently |

Tests 1 and 2 were reproduced against the original 4.7.7 working build, then passed against the fixed Chrome build via Chrome DevTools MCP 1.17.0 / Chrome 159 on macOS. Test 3 passed against the fix. The local [Shadow DOM freeze reproduction](autostop-shadow-dom-repro.html) preserves the reported workload. Open http://127.0.0.1:8000/autostop-shadow-dom-repro.html, click Build Nested Shadow DOM (default 8×12), then repeat with 8×18 and style mutations enabled. The fixed build previously passed the larger case with no >50 ms long tasks.

Implementation: maintain per-video state and stable panel IDs; track only added/removed videos, no full document rescans during playback or style churn. Observe open roots discovered through traversal and a small MAIN-world `attachShadow` event bridge. The bridge has no extension APIs or private data. It emits only while the isolated AutoStop script is watching. Closed shadow roots and sites that bypass or replace the native attachShadow hook are not guaranteed. Other browser targets need separate compatibility testing.

Unit test: `node --test tests/autostop-shadow-dom.test.js`.
