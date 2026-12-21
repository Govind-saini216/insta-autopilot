# insta-autopilot 🤖📱

Har hafte **4 carousel posts + 4 reels** khud render hote hain aur official Instagram API se khud publish hote hain.
Zero servers — sab GitHub Actions par free chalta hai (Mon / Wed / Fri / Sun, 7 PM IST).

```
content/bank.json   → 16 posts + 16 reels ready (Hinglish, React/RN/Node + "hire me" content)
src/render.js       → JSON → 1080x1350 slides (JPG) + 1080x1920 reels (MP4), sharp + ffmpeg
src/publish.js      → Instagram Graph API: carousel + reels publish, token refresh
src/generate.js     → (optional) bank khatam ho jaaye to Claude naya batch likh deta hai
src/run.js          → ek run = 1 post + 1 reel
.github/workflows   → cron schedule
config.json         → aapka naam, handle, tagline, CTA, colors, hashtags
```

---


> **Update (Dec 2026):** naye Meta apps mein "Instagram login" band hai. Ye project ab default **Unified login** use karta hai:
> `IG_ACCESS_TOKEN` = Business portfolio ka **System-user access token** (kabhi expire nahi hota, `GH_PAT` refresh ki zaroorat nahi),
> `IG_USER_ID` = Instagram account ki ID (Business settings → Instagram profiles). Token `IG...` se shuru ho to code apne aap Instagram-login mode use karta hai (60 din, `GH_PAT` se auto-refresh); `EAA...` ho to Unified mode.

## Setup (ek baar, ~30 min)

### 1. Instagram account ready karo
1. Instagram app → account banao. Username: `govindbuildsapps`.
   Jo bhi username mile, wahi `config.json` → `handle` mein likh do.
   Name field: `Govind Saini | React & App Developer` (ye search mein aata hai).
2. **Settings → Account type and tools → Switch to professional account → Creator** (ya Business). Public rakho.
3. Bio set karo: kya banate ho + "DM 'APP'" + portfolio link.

### 2. Instagram API access (free)
1. https://developers.facebook.com → **My Apps → Create App**.
   Use case: **"Instagram"** / *Manage messaging and content on Instagram* → Business type.
2. App dashboard → **Instagram → API setup with Instagram login**.
3. Step "Generate access tokens" → **Add account** → apna Instagram account login karke allow karo.
4. Wahan se copy karo:
   - **Instagram user ID** → `IG_USER_ID`
   - **Access token** (long-lived, 60 din) → `IG_ACCESS_TOKEN`

   Permissions chahiye: `instagram_business_basic`, `instagram_business_content_publish`.
   (App "Development" mode mein bhi aapke apne account par publish karna kaam karta hai — App Review ki zaroorat nahi.)

### 3. GitHub repo
1. Is folder ko ek **public** GitHub repo mein push karo
   (public isliye kyunki Instagram ko media ke public URLs chahiye — hum free jsDelivr CDN (`cdn.jsdelivr.net/gh/...`) use karte hain jo public repo ki files serve karta hai.
   Private rakhna hai to media kahin aur host karo aur `MEDIA_BASE_URL` variable set karo, e.g. Cloudflare R2 / S3 public bucket).
2. Repo → **Settings → Secrets and variables → Actions → New repository secret**:

   | Secret | Zaroori? | Kya hai |
   |---|---|---|
   | `IG_USER_ID` | ✅ | Step 2 se |
   | `IG_ACCESS_TOKEN` | ✅ | Step 2 se |
   | `GH_PAT` | recommended | GitHub Personal Access Token (classic, `repo` scope). Isse workflow har run par IG token refresh karke wapas secret mein save kar deta hai → token kabhi expire nahi hota. Nahi doge to har ~50 din mein token manually update karna padega. |
   | `ANTHROPIC_API_KEY` | optional | Bank ke 16+16 items khatam hone par Claude nayi posts/reels likh deta hai. Nahi doge to content repeat hota hai (4 hafte ka cycle). |

3. **Settings → Actions → General → Workflow permissions → "Read and write permissions"** ✅ (workflow media + state commit karta hai).

### 4. Personalize karo
`config.json` mein `name`, `handle`, `tagline`, `cta`, colors badlo. Chaaho to `content/bank.json` mein apne real projects ke case studies daal do (p02, p09, p15 wale placeholders hain — apne numbers daalo, zyada believable lagega).

### 5. Test
- Repo → **Actions → Instagram autopilot → Run workflow → dry_run = true**
  → "preview" artifact download karke slides + reel dekho. Kuch publish nahi hota.
- Phir **Run workflow** (dry_run off) → pehla post + reel live! Instagram kholke check karo.
- Uske baad kuch nahi karna. Har Mon/Wed/Fri/Sun 7 PM IST khud chalega.

---

## Local preview
```bash
npm install
node src/render.js post p01     # out/preview/p01_*.jpg
node src/render.js reel r01     # out/preview/r01.mp4
DRY_RUN=true node src/run.js    # pura run bina publish ke (media/ folder mein)
```

## Kaise kaam karta hai
1. `state.json` se next post/reel index uthata hai.
2. Render karta hai → `media/YYYY-MM-DD/` mein commit + push.
3. Instagram API ko jsDelivr URLs deta hai → carousel container → publish; reel container → processing wait → publish.
4. `state.json` update + commit. Token refresh (agar `GH_PAT` hai).

## Schedule badalna
`.github/workflows/post.yml` → cron (UTC mein hai). `30 13 * * 1,3,5,0` = 19:00 IST Mon/Wed/Fri/Sun.
Roz chahiye? → `30 13 * * *` (7 posts + 7 reels / week).

## Dhyan rakhne wali baatein
- Instagram limit: 100 API posts / 24h — hum 2 karte hain, koi issue nahi.
- Reels: 3s–15min, 9:16, H.264 + AAC audio track (silent track include hai). Music nahi hai (copyright-safe); chaaho to Instagram app mein baad mein "Add audio" kar sakte ho — post edit nahi hota, lekin app se publish kiye reels par original audio replace possible hai. Sabse simple: bina music chalne do, code-tips reels par captions zyada matter karte hain.
- Agar koi run fail ho → Actions tab mein red cross + email aata hai. 90% cases: token expire (Step 2 dobara, secret update).
- Engagement ke liye: comments ka reply aap karo, DMs aap dekho — wahi se kaam aata hai. Baaki sab auto.
