// הגדרות האפליקציה — הקובץ היחיד שצריך לערוך.
// ברירת מחדל: ייצור. לעבודה מול סביבת הבדיקה: לפתוח פעם אחת עם ‎?test=1‎ (‎?test=0‎ מחזיר).
(function () {
  const PROD = 'https://script.google.com/macros/s/AKfycbzMlOJalpq4SYXpnsXAbIP3ffLdznl9rxSb6zsAyBdTFiAHzotsfAT92WRIOdBrLZY0/exec';
  const TEST = 'https://script.google.com/macros/s/AKfycbwlmTi76_W2NMOzz8uNBpBaDNF1x3qFIOIx_A7SyHTmBz6RX2R37s7fKHOoBz1euJdx/exec';
  let test = false;
  try {
    const q = new URLSearchParams(location.search).get('test');
    if (q === '1') localStorage.setItem('ec_env_test', '1');
    if (q === '0') localStorage.removeItem('ec_env_test');
    test = localStorage.getItem('ec_env_test') === '1' || PROD.startsWith('REPLACE_ME');
  } catch (e) {}
  window.APP_CONFIG = { API_URL: test ? TEST : PROD, TEST: test };
})();
