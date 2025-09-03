import sqlite3 from 'sqlite3';
import { open } from 'sqlite';
import fs from 'fs';
import path from 'path';

const dataDir = path.join(process.cwd(), 'data');
if(!fs.existsSync(dataDir)) fs.mkdirSync(dataDir);

let dbPromise;
export async function getDb(){
  if(!dbPromise){
    dbPromise = open({ filename: path.join(dataDir,'app.sqlite'), driver: sqlite3.Database });
  }
  return dbPromise;
}
