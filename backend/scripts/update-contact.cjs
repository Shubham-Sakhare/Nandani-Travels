const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, '..', 'data', 'nandini_travel.db'));

db.prepare(`
  UPDATE website_settings SET
    contact_phone = '+91 77218 05987',
    contact_email = 'nandinimh2463@gmail.com',
    whatsapp_number = '917721805987',
    admin_notification_phone = '+91 77218 05987',
    admin_notification_whatsapp = '917721805987',
    updated_at = datetime('now')
  WHERE id = 1
`).run();

const row = db.prepare('SELECT contact_phone, contact_email, whatsapp_number FROM website_settings WHERE id = 1').get();
console.log('Updated successfully:', JSON.stringify(row, null, 2));
db.close();
