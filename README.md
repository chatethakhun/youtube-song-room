# ห้องขอเพลง YouTube

Svelte 5 + Vite + TypeScript + Firebase (Firestore + Anonymous Auth). สเปคอยู่ในเอกสาร Claude Docs "สเปค: เว็บห้องขอเพลง YouTube"

## ตั้งค่า

1. สร้างโปรเจกต์ Firebase → เปิด **Firestore** และ **Authentication → Anonymous**
2. เพิ่ม Web app ใน Firebase แล้วคัดลอกค่า config
3. สร้าง YouTube Data API v3 key (จำกัดด้วย HTTP referrer)
4. `Copy-Item .env.example .env` แล้วกรอกค่าทั้งหมด

## รันด้วย Docker (ไม่ต้องติดตั้ง Node)

```powershell
docker compose up
```

เปิด http://localhost:5173

Build / type-check:

```powershell
docker compose run --rm web sh -c "npm install && npm run check && npm run build"
```

## Deploy (GitHub Pages)

1. push โค้ดขึ้น GitHub repo (branch `main`)
2. Settings → Pages → Source เลือก **GitHub Actions**
3. Settings → Secrets and variables → Actions → เพิ่ม secrets: `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`, `VITE_YT_API_KEY`
4. deploy ด้วยการ push **tag เวอร์ชัน** (push เข้า `main` เฉยๆ จะรันแค่ CI ตรวจ type และ build ไม่ deploy):

   ```powershell
   git tag v1.0.0
   git push origin v1.0.0
   ```

   workflow `.github/workflows/deploy.yml` จะ build (ฝังเลขเวอร์ชันไว้ท้ายหน้าเว็บ) → deploy → สร้าง GitHub Release พร้อม release notes อัตโนมัติ ได้ลิงก์ `https://<user>.github.io/<repo>/` (รันมือที่แท็บ Actions ก็ได้ แต่จะไม่สร้าง Release)

   ต้องอนุญาตให้ environment `github-pages` deploy จาก tag `v*` (Settings → Environments → github-pages → Deployment branches and tags)
5. Firebase console → Authentication → Settings → **Authorized domains** เพิ่ม `<user>.github.io` (ไม่งั้น Anonymous login ไม่ผ่าน)
6. Google Cloud Console → HTTP referrer ของ YouTube API key เพิ่ม `https://<user>.github.io/*`
7. deploy Security Rules แยกต่างหาก (Pages ไม่รวม): วางเนื้อหา `firestore.rules` ใน Firebase console → Firestore → Rules หรือรัน `npx firebase-tools deploy --only firestore:rules`

หมายเหตุ: ลิงก์ห้องเป็นแบบ `https://<user>.github.io/<repo>/#/room/<รหัส>` (ใช้ `#` เพราะ GitHub Pages ไม่รองรับ rewrite) ค่า `VITE_*` ถูกฝังในไฟล์ JS ที่ build จึงมองเห็นได้จากเบราว์เซอร์ ปกป้องด้วย referrer restriction และ Security Rules เท่านั้น

## หมายเหตุการออกแบบ

- ผู้สร้างห้องเป็น Host ผ่าน Anonymous Auth uid (`hostUid`) สิทธิ์ถูกบังคับด้วย `firestore.rules` ไม่มี token ลับ และผูกกับเบราว์เซอร์ที่สร้างห้อง
- doc id ในคิวคือ `videoId` จึงกันเพลงซ้ำด้วย transaction ได้โดยไม่ต้อง query
- ห้องที่ไม่มีกิจกรรมเกิน 24 ชม. ถูกแสดงเป็น "ปิดแล้ว" ฝั่ง client (ข้อมูลยังอยู่ใน Firestore ถ้าต้องการลบจริงให้ตั้ง TTL policy)
- ยังไม่มี rate-limit ต่อคน
