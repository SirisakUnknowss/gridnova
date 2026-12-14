# Guest activation · Play Now

## วิธีดูตัวเลข

เปิด Supabase SQL Editor ของ **gridnova-staging** (ovonfkjwhckjgqozcsso) และรัน [guest-activation.sql](./guest-activation.sql) ทั้งไฟล์ด้วยบัญชีผู้ดูแล ผลลัพธ์ 30 วันล่าสุด แยกวัน UTC ตาม visitor_sessions ตัวเลข staging มีผู้ทดสอบปะปน ห้ามใช้วัดผลผู้เล่นจริง

หนึ่งหน่วยคือ session_id เดิมใน localStorage ต่อวัน UTC การรีเฟรชหรือเปิดหลายแท็บด้วย storage เดียวกันยังนับครั้งเดียว ข้ามเที่ยงคืน UTC ขึ้นวันใหม่ ไม่โยงการสมัครข้ามวันหรือข้ามอุปกรณ์ การล้างข้อมูลเบราว์เซอร์เปลี่ยน session ได้

| คอลัมน์ | ความหมาย |
| --- | --- |
| sessions, legacy_board_pct, legacy_engaged_pct | ทุก session รวมสมาชิก ร้อยละที่เข้า view game_* และร้อยละที่มี visitor_sessions.engaged ตามระบบเดิม view อาจถูกบันทึกก่อน mount สำเร็จ |
| guest_visits, guest_board_pct, guest_engaged_pct | session ที่เข้าแบบ Guest โดยเก็บสถานะตอนเข้าไว้แม้ภายหลังสมัคร เปิดกระดาน 81 ช่องสำเร็จทุกโหมด และลงเลขครบ 3 ครั้งตาม RPC เดิม หารด้วย guest_visits |
| shown → clicks → boards → three_moves | Guest ที่มีสิทธิ์และเห็นปุ่ม → กด → Easy Practice พร้อมเล่น → ลงเลขครั้งที่ 3 ในเกม Play Now รวมจำนวนก่อน Resume |
| finishes, wins, signups | จบด้วยชนะหรือ Game Over หลังผ่านสามครั้ง, ชนะอย่างเดียว, และบัญชีใหม่ที่ยืนยันแล้วเข้าสู่ระบบหลังจบเกม ไม่รวมกดเปิดฟอร์ม รอยืนยันอีเมล หรือการล็อกอินบัญชีเดิม |
| play_now_board_pct, play_now_three_pct, finish_pct, signup_pct | แต่ละขั้นหารด้วย shown ใช้ดูผลเฉพาะกลุ่มที่เห็น Play Now |
| signup_after_finish_pct | สมัครสำเร็จหารด้วย finishes |

เกณฑ์ทดลองเปิดกระดาน 25.3% → 45% และลงเลขครบสามครั้ง 15.2% → 30% เป็นค่าฐานและเป้าหมายที่ได้รับ ใช้คอลัมน์ legacy เทียบย้อนหลังเมื่อฐานเดิมใช้ทุก session และดู guest กับ play_now แยกเพื่อไม่เทียบคนละกลุ่ม ก่อน rollout ไม่มีข้อมูล milestone ใหม่ ค่าอัตราที่ไม่มีตัวหารจะแสดง NULL ควรเทียบเฉพาะวันเต็มที่เก็บข้อมูลครบ ยังไม่มีข้อสรุปเรื่อง conversion

## ขอบเขต

- ใช้ Practice เดิมและ seed จาก stage ไม่มี heart gate ผู้เล่นที่มีเซฟใช้ Continue Practice หรือทางเข้าเดิมของโหมดนั้น การเช็กประวัติเดิมล้มเหลวจะไม่เปิดเกมทับ
- เกณฑ์ 3 ครั้งใช้ handleNumber เดิม รวมการลงเลขผิด ไม่นับจดโน้ต Hint ลบ Undo หรือ Redo การเปิดเมนู ออก และรีเฟรชไม่ถือว่าจบ
- migrate_guest_scores ย้ายประวัติเกมที่จบและบันทึกสำเร็จของ session นี้เมื่อเข้าสู่ระบบ ไม่มีการรับประกันการย้ายเหรียญ XP เซฟค้าง หรือผลแพ้
- Analytics ส่งแบบ best effort หาก offline อาจขาดบางขั้น ฐานข้อมูลใช้คีย์วัน/session/step กันซ้ำโดยไม่รบกวน session_views ของ admin
- ต้องติดตั้ง migration 20261213120000_guest_activation.sql และ 20261213120100_activation_visit.sql ก่อน frontend ใช้เฉพาะ staging ในรอบนี้

เดิม staging ปฏิเสธ upsert ของ visitor_sessions จึงไม่มีแถวให้เทียบย้อนหลัง RPC ใหม่บันทึกเฉพาะแถวแรกของวันและใช้ตัวตนจากระบบล็อกอิน ไม่ให้ browser อ่านหรือแก้ตารางโดยตรง
