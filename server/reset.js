import { resetDatabase } from './seed.js';
import { DB_PATH } from './db.js';

resetDatabase();
console.log(`Base de démonstration StockPilot réinitialisée : ${DB_PATH}`);
console.log('Admin   : admin@stockpilot.demo / Admin123!');
console.log('Gestion : gestion@stockpilot.demo / Gestion123!');
