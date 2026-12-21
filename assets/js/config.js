/* ============================================================
   ตั้งค่าเว็บไซต์ (เวอร์ชัน GitHub Pages)
   - GitHub Pages รัน PHP/MySQL ไม่ได้ จึงตั้ง USE_API = false
     เว็บจะใช้ข้อมูลใน data.js และเก็บรายชื่อผู้ร่วมลงชื่อไว้ในเบราว์เซอร์ (localStorage)
   - แก้ไขเนื้อหา/คำถามได้ที่ assets/js/data.js
   ============================================================ */
const APP_CONFIG = {
  API_URL: 'api/index.php',
  USE_API: false,
  FALLBACK_TO_LOCAL: true,
};
