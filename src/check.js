// npm run check  → token sahi hai ya nahi, kaunsa account hai, aur publish quota.
import { whoAmI, publishLimit } from "./publish.js";

const need = ["IG_ACCESS_TOKEN"];
for (const k of need) if (!process.env[k]) { console.error(`❌ ${k} set nahi hai`); process.exit(1); }

try {
  const me = await whoAmI();
  console.log(`✅ Token OK → @${me.username}  (account_type: ${me.account_type})`);
  console.log(`   IG_USER_ID = ${me.user_id}   ← yahi GitHub secret mein daalna hai`);
  if (me.account_type === "PERSONAL") console.log("⚠️  Account PERSONAL hai — Instagram app mein Professional (Creator) par switch karo.");
  if (process.env.IG_USER_ID) {
    if (String(process.env.IG_USER_ID) !== String(me.user_id)) console.log(`⚠️  IG_USER_ID (${process.env.IG_USER_ID}) match nahi karta — ${me.user_id} use karo.`);
    else {
      const lim = await publishLimit().catch(() => null);
      if (lim) console.log(`   Aaj ke publish: ${lim.quota_usage} / ${lim.config?.quota_total ?? 100}`);
    }
  }
} catch (e) {
  console.error("❌", e.message);
  console.error("   Token galat/expired hai, ya content_publish permission nahi di. README Step 3 dobara dekho.");
  process.exit(1);
}
