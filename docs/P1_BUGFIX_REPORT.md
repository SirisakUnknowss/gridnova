# GridNova P1 Bugfix Report

13 ธันวาคม 2569 · staging · [baaeb72](https://github.com/SirisakUnknowss/gridnova/commit/baaeb720e02557ca1556a5a2d7cd6dfee4931187)

## 1. Executive Summary

แก้ 3 จุดที่กระทบหัวใจและการแข่งขัน ทดสอบอัตโนมัติผ่าน 153/153 เคส รวม 20 เคสใหม่ ติดตั้ง RPC เฉพาะ Supabase staging และทดสอบยอดจริงใน transaction ที่ rollback ทุกครั้ง ไม่มีการแก้ main หรือฐานข้อมูล production

## 2. Root Cause

- P1-001 — playDaily ไม่ส่ง heartConsumed ให้ saveProgress และ playDailyResume เรียก handleWin ตรง ทำให้เซฟไม่มีหลักฐานการหักและ callback ไม่คืนหัวใจ แม้มีฟิลด์ heart_consumed อยู่แล้ว ส่วน refund_heart เดิมไม่มีรหัสรอบสำหรับแยกคำขอซ้ำ
- P1-002 — gateHeart เรียก consumeForStart ก่อน startTimeAttack และ solve เมื่อเกิดข้อผิดพลาดจึงออกจากฟังก์ชันหลังหักหัวใจแล้ว คำขอเดิมที่หมดเวลาอาจประมวลผลบนเซิร์ฟเวอร์ไปแล้ว
- P1-003 — Time Attack ใช้ mode practice และแยกด้วย timeAttack ทั้ง updateHintButton และ useHint ยกเว้นเพียง Daily กับ Book ส่งผลให้ผู้เล่นซื้อครั้งที่ 4 ได้ ทั้งที่ submit-time-attack-score นับ isHint และปฏิเสธเมื่อเกิน 3

## 3. Before / After

| จุด | ก่อน | หลัง |
|---|---|---|
| Daily | ออกจากเกมแล้วสิทธิ์คืนหาย | เซฟรหัสรอบ เจ้าของ และผลการหักตั้งแต่เปิดกระดาน ใช้ callback เดียวกันเมื่อเล่นต่อ |
| Time Attack | หักก่อนรู้ว่าเล่นได้ | ยืนยันก่อน ขอ ticket ตรวจ tier เวลา รูปแบบ และคำตอบ แล้วจึงหักก่อน mount หาก mount ล้มเหลวจะสั่งยกเลิก |
| Hint | ปุ่มและปุ่มลัดเข้าสู่การซื้อได้ | หยุดทั้งสองทางเมื่อใช้ครบ 3 ครั้ง |

## 4. ไฟล์ที่แก้

- src/lib/hearts.ts
- src/lib/local-db.ts
- src/lib/run-hearts.ts
- src/main.ts
- src/ui/views/game.ts
- supabase/migrations/20261213100000_run_hearts.sql
- tests/lib/p1.test.ts
- docs/P1_BUGFIX_REPORT.md

ตรวจ src/ui/components/hearts.ts, src/lib/api.ts, start-time-attack, submit-time-attack-score และ RPC เดิมแล้ว ใช้เส้นทางใหม่เฉพาะ Daily ปกติและ Time Attack ไม่แก้ migration เดิมหรือเพิ่ม dependency

## 5. Test Cases

ก่อนแก้ รันชุดตั้งต้น 6 เคส ล้มเหลว 3 เคส ได้แก่ Daily ไม่ส่งสถานะการหัก, ขอ ticket ล้มเหลวแต่เรียกตัวหักแล้ว และปุ่ม Hint ของ Time Attack ยังเปิดอยู่ อีก 3 เคสผ่าน การตรวจ Daily รอบแรกเป็นการตรวจการเชื่อมต่อในซอร์ส หลังแก้เพิ่มการเรียก callback จริงโดยจำลองส่วนแสดงผล

| ทดสอบหลังแก้ | ผล | ขอบเขต |
|---|---|---|
| Daily resume | PASS | จำลองเซฟผ่าน JSON ทั้งหัก ไม่หัก และเซฟเก่า เรียกชนะซ้ำส่งผลครั้งเดียว |
| Guest | PASS | 5 → 4 → 5 หักเกมใหม่เหลือ 4 ส่งคืนรอบเก่าซ้ำยังเหลือ 4 |
| Member | PASS | ทดสอบ SQL บน staging ยอด 3 → 2 → 3 รวม start/win ซ้ำ, legacy และ Infinite ที่ยอดคงเดิม |
| Time Attack | PASS | จำลอง offline, timeout แล้วตอบช้า, puzzle ผิดรูปแบบ ขัดกันหรือแก้ไม่ได้, กดซ้ำ, mount ล้มเหลว, เริ่มใหม่ ชนะ แพ้ ออก และส่งคะแนนผ่าน callback |
| คำขอซ้ำและสลับลำดับ | PASS | จำลอง reconnect และทดสอบ SQL ด้วย ticket บน staging ทั้ง cancel ซ้ำและ cancel ก่อน start |
| Hint และเหรียญ | PASS | ทดสอบตัวจัดการปุ่มลัด 5 ครั้ง ใช้ได้ 3 ครั้ง ไม่เปิด popup และไม่เรียก spendCoins ตรวจสถานะปุ่ม Daily, Book และ Practice ซึ่ง Random ใช้ร่วมกัน |
| Browser E2E | BLOCKED | ถึงหน้า Admin access only ไม่มี session จึงยังไม่ได้รีเฟรช IndexedDB ในเบราว์เซอร์ เล่นจนชนะ หรือยืนยันยอด wallet และอันดับจริงผ่าน UI |

## 6. Regression Test Results

| คำสั่ง | ผล |
|---|---|
| npm run test:run | PASS 31 ไฟล์ 153 เคส |
| npm run typecheck | PASS |
| npm run lint | PASS 0 errors, 54 warnings เดิม ตรวจเทียบข้อความก่อนและหลังแล้ว |
| npm run build | PASS สร้าง PWA และ service worker สำเร็จ |

## 7. ผลกระทบต่อ Game Economy

หักหนึ่งหัวใจต่อรอบที่เริ่มสำเร็จ คืนได้หนึ่งครั้งเมื่อชนะ แพ้หรือเลิกเล่นไม่มีการคืนอัตโนมัติ Infinite ไม่มีการหักหรือเพิ่มหัวใจ ไม่มีการขาย Hint ใน Time Attack ไม่แก้สูตรคะแนน ราคา รางวัล หรือ leaderboard การจับเวลายังอิง issued_at จึงรวมเวลารอ RPC หลังออก ticket

## 8. ความเสี่ยงที่ยังเหลือ

- เซฟเก่าไม่มีรหัสรอบหรือเจ้าของ สมาชิกใช้เหตุการณ์ล่าสุดของวัน UTC และคืนเฉพาะเมื่อพบหลักฐานหักที่เข้าเงื่อนไข อาจพลาดหากมีการคืนเกมอื่นแทรก หรือจับคู่คลาดเคลื่อนกับ Monthly ที่บันทึก mode daily เหมือนกัน Guest เก่าถือว่าจ่ายเมื่อไม่มีค่า false และคืนได้ครั้งเดียวต่อวัน
- ถ้าหักสำเร็จแต่เครือข่ายหลุด ยอดอาจลดชั่วคราวจนคำขอยกเลิกสำเร็จ ระบบลองใหม่เมื่อออนไลน์หรือเข้าสู่ระบบ การล้าง localStorage ก่อนซิงก์อาจทำให้คำขอหาย
- Guest ใช้ localStorage บนอุปกรณ์เดิม ยังไม่ได้ทดสอบการเขียนพร้อมกันข้ามแท็บ การตรวจผลชนะยังอาศัย callback ฝั่งเกมตามระบบเดิม

## 9. Staging Deployment Status

- PASS GitHub staging จาก 8a497db เป็น baaeb72 ตรวจ tree SHA ตรงกับไฟล์ที่ทดสอบ
- PASS Supabase xrtgcxofjisqaigaaboy ติดตั้ง run_hearts และทดสอบซ้ำหลังติดตั้ง
- PASS [GitHub CI](https://github.com/SirisakUnknowss/gridnova/actions/runs/49084123974) ผ่าน lint, typecheck, test และ build
- FAIL [Deploy Web](https://github.com/SirisakUnknowss/gridnova/actions/runs/49084123951) หยุดที่ Verify isolated staging backend ค่า VITE_SUPABASE_URL ไม่ตรงกับ https://xrtgcxofjisqaigaaboy.supabase.co จึงข้าม build และ Cloudflare upload ไม่สามารถดูหรือแก้ Environment secrets จาก session นี้ได้ ไม่ปิดการตรวจแยกฐานข้อมูล
- BLOCKED [เว็บ staging](https://staging.gridnova.pages.dev/) ต้องเข้าสู่ระบบผู้ดูแลเพื่อทดสอบเกม

## 10. Production Readiness

**HOLD** ต้องแก้ VITE_SUPABASE_URL และตรวจ VITE_SUPABASE_ANON_KEY ใน GitHub Environment staging แล้วรัน Deploy Web ซ้ำให้สำเร็จก่อน รอทดสอบบนเว็บ staging ด้วย Guest และ Member รวมถึงรีเฟรชระหว่าง Daily, ตัดเครือข่ายระหว่างเริ่มเกม, ตรวจยอดและส่งคะแนน Time Attack หลังใช้ 3 hints ควรติดตั้ง migration ก่อนปล่อย client เมื่อได้รับอนุมัติ production

## Backlog แยกจาก P1

- ลด ESLint warnings เดิม 54 รายการ
- กำหนดอายุการเก็บประวัติ run_hearts และแยกประเภทเหตุการณ์ Monthly ในการติดตามหัวใจ
