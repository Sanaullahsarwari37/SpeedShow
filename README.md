# SpeedShow by TalkNest

A fast, private internet speed test (Next.js 16, App Router, Tailwind CSS 4) in a modern dark design: calibrated speed dial, live throughput chart and sky weather card. It combines download and upload tests with live local time, weather and connection details.

**Measures:** download, upload, idle latency, jitter and **loaded latency** (bufferbloat), with a live trace.
**Also shows:** public IP, ISP + ASN, location, a live local clock for any city, weather (now, hourly temperature / precipitation / wind tabs, 10 days), a plain-language rain outlook, UV, air quality, sun position and moon phase.

## Run

```bash
npm install
npm run dev          # http://localhost:3000
npm run build && npm start
```

Node 20.9+. Set `NEXT_PUBLIC_SITE_URL=https://your-domain.com` in production (canonical URLs, sitemap, Open Graph).

Before deploying, set `NEXT_PUBLIC_SITE_URL` to the public origin and rebuild. Vercel can supply `VERCEL_PROJECT_PRODUCTION_URL` automatically. With no configured origin the app omits absolute canonical links, structured data and sitemap entries to avoid publishing localhost URLs. Vercel previews request no indexing.

## How the test works

The standard test starts after four visible seconds and can use hundreds of MB. You can cancel auto-start or open Details to pause auto-start and select Low data. When the browser reports cellular data or data saving, testing defaults to manual low data. Each limited direction reserves at most 5,000,000 payload bytes across all requests, including retries.

The browser warms Cloudflare and, outside localhost, the same-origin SpeedShow route. It prefers Cloudflare unless unreachable or at least 400 ms and four times as slow. If a standard test fails before receiving data, one retry prefers the alternate route. The fallback is always limited. Hosting it incurs server requests and bandwidth. The route limits each body to 250,000 bytes and uses per-instance rate limits.

Up to seven idle HTTP probes follow warm-up. At least three must succeed. Ping is the median. Jitter averages absolute differences between adjacent successful probes without bridging gaps. A missed HTTP response cannot establish packet loss.

Standard transfers run for 5–15 seconds with one to eight concurrent requests. Download excludes the first second after data starts arriving. Upload uses only acknowledged POST payloads. Once a full second of confirmations follows the initial ramp, it measures from the first acknowledgement at least one second after the first response. Until then it uses the full stage. Unfinished uploads are excluded, which can understate speeds on slow or high-latency links. Limited tests include startup and can finish earlier. The dial and graph show running estimates. Browser progress events estimate data usage. The ISP comes from IP lookup. Results include the route beyond the ISP.

Stable means both estimates stayed within 2% of their respective final readings for at least 2.5 seconds without missed idle probes or transfer retries. The last two seconds of byte flow must also be within 15% of the estimate. This describes consistency within the run, not absolute accuracy. Hidden tabs and detected network changes interrupt the test.

The bufferbloat grade uses the larger of the two loaded median pings minus the idle median. Both directions must have samples. Routing, Wi-Fi, VPNs and other traffic can affect results. Data usage is an estimate of payload bytes and excludes protocol overhead.

Run `npm test` on Node 22.18+ for measurement and formatting tests, and `npm run typecheck` for TypeScript checks.

## Weather and local time

The sky backgrounds are illustrative CC0 photographs, selected by condition and blended with the local sky colors. They are not webcam images. Credits go to [desilia](https://commons.wikimedia.org/wiki/File:Cumulus_clouds_in_the_sky.jpg) and [Mitchfeatherston](https://commons.wikimedia.org/wiki/File:Dark_Clouds_in_the_Sky.jpg).

**Provider:** [Open-Meteo](https://open-meteo.com/): free, open source, open data (CC BY 4.0), no key. Its *best match* automatically uses the highest-resolution national model for each location (e.g. ICON-D2, AROME, HRRR). A 15-minute precipitation nowcast for the next 2 hours sharpens the rain outlook ("Rain starting around 8:15 PM").

Forecast and air quality are fetched together. Concurrent requests for the same rounded coordinates share one lookup per server instance. The browser schedules refreshes around the provider's quarter-hour updates and retries stale forecasts every two minutes. After 30 minutes, or on a failed refresh, the card labels the last forecast and hides minute-by-minute predictions. Hourly precipitation is shown at the start of its interval. Missing readings stay unavailable. The sky follows the live conditions: clear shows full sun, partly cloudy shows the sun with a few clouds, overcast shows a grey cloud deck, fog shows drifting mist, and drizzle, rain and snow fall with the reported intensity. Thunderstorms add lightning bolts. Cloud opacity follows the reported cloud cover. Colours follow the time of day at that place (dawn, day, dusk, night), and the sun and moon are drawn where they actually are, glowing through or hidden by cloud. The local clock ticks live from the place's IANA time zone (DST-correct) and shows how far ahead or behind you it is. Search any city; the choice is remembered in the browser. The hourly chart has Temperature, Precipitation and Wind tabs; pick any day in the 10-day list to chart its hours.

## Performance

- Home and privacy pages are static (SSG); only the test widgets hydrate. The weather card is code-split.
- Live numbers ease inside the download readout only, so the rest of the page doesn't re-render 60×/s. Cards below the test are memoised with stable callbacks.
- Clocks tick per second; the sun position updates per minute (shared timers).
- No animation library, no Radix, no CVA (removed `motion`, `@radix-ui/react-slot`, `class-variance-authority`).
- Glass blur is lighter on phones and the animated background blobs only run on tablets/desktops (the main mobile GPU cost before). One shared 1 s ticker for all clocks.
- Server lookups share concurrent requests per IP. Successful ISP and VPN responses are cached in memory for up to 10 minutes. Hosting alone does not imply VPN use. If no ISP is identified, connection details label the network operator separately.

## Motion & scrolling

- **Smooth scrolling:** `components/smooth-scroll.tsx` runs [Lenis](https://github.com/darkroomengineering/lenis) for inertial wheel scrolling and eased in-page jumps (offset for the sticky header). Touch devices keep native scrolling; "reduce motion" turns smoothing off. Nested scrollers opt out with `data-lenis-prevent`.
- **Scroll reveals:** add `data-reveal` (one block) or `data-reveal="stagger"` (children follow one by one). `components/reveal-observer.tsx` uses one IntersectionObserver and picks up late content. Content is only hidden once JS runs, so it stays visible without JS and to search engines.
- **Entrance & live numbers:** the test section builds in stages (`rise-in` with `--d` delays); download stays visible during upload, with further metrics under Details. numbers ease with frame-rate-independent smoothing; a hairline in the header tracks scroll progress (CSS scroll timeline).
- All motion is off with `prefers-reduced-motion`.

## SEO

Metadata API (title ≈60 chars, description ≈155), canonical URLs, Open Graph + Twitter images, `sitemap.ts`, `robots.ts`, manifest, JSON-LD (Organization, WebSite, WebApplication, BreadcrumbList on /privacy), server-rendered guide content, semantic headings, `next/font` via Geist.

## Project layout

```
app/                 pages (/, /privacy), API (/api/network|weather|geocode|speed), SEO files, OG image
components/
  ui/                button, surface (+ header), primitives (chip, icon tile, section heading, live dot, skeleton)
  speed/             speed-test (orchestrator), readout, result-tiles, live-chart
  weather/           weather-card, sky, instruments, panels (hourly, sun & moon, 7-day), place-search, use-sun
  network-card, local-time, guide, header, footer
hooks/               use-speed-test, use-live (eased value + chart samples), use-now (shared tickers),
                     use-stored (localStorage state), use-queries, use-ui (svg ids, copy feedback)
lib/                 theme (metric labels/colours/tones), svg (chart paths), speedtest engine,
                     weather (codes, parsing, sky, moon), format (units, time zones), http helpers
```

## Design system

- **Metric colors and icons** (`lib/theme.ts`): label, icon and colours for download, upload, ping, loaded ping and jitter. The readout, tiles and chart all read from it.
- **Brand mark** (`lib/brand.ts`): one definition of the gauge logo. `<LogoMark>`, `app/icon.svg` (generated from `markSvg()`), the Apple icon, the PWA icons (`/pwa-icon/192|512|maskable`, rendered at build time) and the social card all use it. No hand-made PNGs.
- **Dark only**: one token set at the top of `app/globals.css` (no theme toggle, no `next-themes`).
- **Surfaces** are Tailwind 4 utilities in `app/globals.css`: `glass` (cards), `tile` (weather overlay), `glass-soft`. Radius scale: `--radius-panel` and `--radius-tile`.
- **`<Surface>` + `<SurfaceHeader>`** render every card the same way; `<SectionHeading>`, `<Chip>`, `<IconTile>` cover the repeated bits.

Brand copy: `lib/site.ts`. Colours: tokens at the top of `app/globals.css`.

## Environment

See `.env.example`: `NEXT_PUBLIC_SITE_URL`, optional `IPAPI_KEY`, `VPN_CHECK=off` to skip VPN detection, optional `OPEN_METEO_API_KEY` for commercial use.
