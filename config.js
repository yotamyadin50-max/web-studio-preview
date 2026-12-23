// הגדרות האתר. זה הקובץ היחיד שבו מחליפים את כתובת המייל.
// Site settings. The e-mail address is changed here and nowhere else.
window.SITE = {
  // כתובת המייל של העסק. כל כפתורי המייל והכתובות בעמוד נלקחים מכאן.
  email: 'CONTACT_EMAIL_PLACEHOLDER',
  mailSubject: 'בקשה להדגמה לעסק שלי',
  mailBody: 'שלום, אשמח לראות הדגמה של אתר לעסק שלי.\nסוג העסק: ',
  a11ySubject: 'בעיית נגישות באתר',
  a11yBody: 'מה לא עבד ובאיזה מכשיר: ',
  // true = גרסת טיוטה: שורות שעוד לא אושרו מסומנות בתווית "לאישור". לפני עלייה לאוויר: false.
  draft: true,
  // true = להציג בעמוד את תוויות "לאישור" (רק כשבודקים טקסטים).
  tags: false,
  // אנימציית הפתיחה בתלת-ממד: true מופעלת (פעם אחת בכל ביקור), false כבויה.
  intro: true,
  // אתרי ההדגמה (תיקיות בתוך demos/). הסדר כאן הוא הסדר בעמוד.
  demos: [
    { id: 'barber', path: 'demos/barber/' },
    { id: 'cakes', path: 'demos/cakes/' },
    { id: 'garden', path: 'demos/garden/' },
  ],
};
