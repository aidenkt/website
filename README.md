## 🌐 My Personal Website

<img width="1631" height="988" alt="file-4174c40d5329bff37a5589ef3a2057c7" src="https://github.com/user-attachments/assets/3b3e8c95-f008-4c84-9619-eb475068fdb6" />


A single-screen landing page with an animated WebGL gradient, a frosted-glass contact card, and not much else. It loads fast, works offline of any framework, and gets out of the way.

<sub>Small easter egg: append `?start` to the URL for a deep-teal palette with the card hidden. I use it as my New Tab page on browsers.</sub>

Signed in with my KT Account, clicking the clock opens a calendar window (`day.js`); the clock, Escape or a click outside closes it. On `?start` it opens by itself unless it was left closed. The calendar comes from `accounts.aidenkt.com/api/me/day`, which answers only the owner's session; visitors get none of it.

The footer clock uses Pacific time. The warm waves start at Berkeley sunrise, green and blue start an hour after sunset, and purple starts at 10 pm. SunCalc runs locally with fixed city coordinates. No visitor location is requested.

### Stack

| | |
|---|---|
| Rendering | Custom GLSL on a small WebGL renderer (`waves-gl.js`; the 404 page still uses Three.js r110), chroma-js. Libraries are self-hosted in `resources/static/vendor/`, byte-identical to the npm releases |
| Page | Hand-written HTML/CSS/JS — no framework, no build step |
| Icons | Inline SVG |
| Server | Express (local dev + analytics middleware) |
| Analytics | PostHog, only when the visitor shares usage information (`analytics.js`: the KT Account's Share Usage Info when signed in; Global Privacy Control and Do Not Track otherwise; session recordings only for a signed-in KT Account with analytics allowed, typed text masked) |
| Hosting | Vercel static |

### Security headers

`vercel.json` sends a Content-Security-Policy on every page: scripts only from this site, KT Accounts
(`accounts.aidenkt.com`, the account button) and the PostHog proxy (`wsp.aidenkt.com`); no inline scripts.
Keep new scripts in files, not inline `<script>` blocks, and add any new outside origin to the policy.
Third-party libraries live in `resources/static/vendor/` rather than on a CDN.
Fonts live in `resources/static/fonts/`, except on `/brand`, which still loads its sample fonts from Google.
Files named `-v<number>.woff2` are cached for a year, so a changed font needs a new file name.

---

<sub>© Aiden Tabrizi</sub>
