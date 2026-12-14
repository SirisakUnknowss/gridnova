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
| Browser E2E | PASS บางส่วน | ผลจริงดูข้อ 9 เครือข่ายล้มเหลวทดสอบแบบจำลอง |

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
- PASS [Deploy Web](https://github.com/SirisakUnknowss/gridnova/actions/runs/49084123951/job/151006903379) หลังแก้ VITE_SUPABASE_URL และ VITE_SUPABASE_ANON_KEY เฉพาะ staging ผ่าน Verify isolated staging backend, Build และ Cloudflare Pages ตรวจหน้า staging หลัง deploy แล้วพบหน้า Admin login
- เข้า [เว็บ staging](https://staging.gridnova.pages.dev/) ผ่านหน้า Admin สำเร็จ

### บัญชีสำหรับทดสอบ staging เท่านั้น

- Login qa-p1@staging.gridnova.pages.dev · Username staging_qa_p1 · Display name Staging QA P1
- บัญชีผู้เล่นสำหรับ QA เท่านั้น ไม่ใช่บัญชี Admin อีเมลนี้เป็นชื่อทดสอบ ไม่มี inbox ยืนยันบัญชีเฉพาะรายใน Supabase staging หลังหน้า signup แจ้งข้อผิดพลาด ไม่เก็บรหัสผ่านใน Git

### ผลทดสอบจริง 13 ธันวาคม 2569

- Guest Daily ผ่าน หัวใจ 5 → 4 ออกแล้ว refresh ช่อง E1 ยังเป็น 2 หลัง Resume สองครั้งยังเหลือ 4 เมื่อชนะคืนเป็น 5 ได้ 5,652 คะแนนใน 01:14
- Member Rush ใช้ Hint 3 ครั้ง ปุ่มปิด กด H ไม่เปิด popup ชนะ 01:07 ได้ 2,803 คะแนนบนจอ ไม่เข้าตาราง เวลา 67 วินาทีต่ำกว่า MIN_TIME 100 ของ Medium ยังไม่ยืนยันรหัสปฏิเสธ
- Member Sprint ผ่าน 01:05 ใช้ 3 Hint ผิด 0 ได้ 889 คะแนน อันดับ 2/2 ใน Leaderboard ตรงกับฐานข้อมูล ได้ 2 เหรียญและหน้าจอแสดง 50 XP
- ทั้งสองรอบมี consume 5 → 4 และ refund 4 → 5 อย่างละหนึ่งครั้งต่อรอบ เหรียญ 100 → 102 ไม่มีรายการซื้อ Hint

## 10. Production Readiness

**HOLD** รอทดสอบ Member Daily Resume และเครือข่ายหลุดระหว่างเริ่มเกมบนเว็บจริง ก่อน release ต้องติดตั้ง migration ในระบบปลายทางเมื่อได้รับอนุมัติ

## Backlog แยกจาก P1

- ตรวจ Guest Level Up แจ้ง +150 แต่ยอด 100 → 256 ตรงกับรางวัล Daily +156 อย่างเดียว
- ตรวจการแจ้งเมื่อส่งคะแนนไม่สำเร็จ และ signup แสดง Something went wrong แม้สร้างบัญชีรอยืนยันแล้ว

- ลด ESLint warnings เดิม 54 รายการ
- กำหนดอายุการเก็บประวัติ run_hearts และแยกประเภทเหตุการณ์ Monthly ในการติดตามหัวใจ
