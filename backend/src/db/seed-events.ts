import dotenv from 'dotenv';
import path from 'node:path';
import type Database from 'better-sqlite3';
import { createDatabase } from './database';
import { EventsService } from '../modules/events/events.service';

type Category = 'concert' | 'comedy' | 'sports' | 'theatre' | 'conference' | 'workshop';

interface SampleEvent {
  code: string;
  name: string;
  category: Category;
  venue: string;
  price: number;
  seats: number;
  days: number;
  hour: number;
}

const catalog: readonly SampleEvent[] = [
  { code: 'CON-101', name: 'Mumbai Music Festival', category: 'concert', venue: 'Harbour Garden, BKC', price: 1499, seats: 500, days: 2, hour: 19 },
  { code: 'COM-101', name: 'The Comedy Weekend', category: 'comedy', venue: 'Laugh Loft, Andheri', price: 499, seats: 150, days: 3, hour: 20 },
  { code: 'SPO-101', name: 'City Cricket Championship', category: 'sports', venue: 'Metro Sports Arena, Dadar', price: 999, seats: 800, days: 5, hour: 18 },
  { code: 'THR-101', name: 'The Grand Theatre Night', category: 'theatre', venue: 'Canvas Theatre, Bandra', price: 799, seats: 200, days: 6, hour: 19 },
  { code: 'CNF-101', name: 'Tech Innovation Summit', category: 'conference', venue: 'Horizon Convention Centre, Powai', price: 1999, seats: 300, days: 7, hour: 10 },
  { code: 'WRK-101', name: 'Art & Creativity Studio', category: 'workshop', venue: 'Maker Studio, Juhu', price: 599, seats: 40, days: 9, hour: 11 },
  { code: 'CON-102', name: 'Electronic Music Experience', category: 'concert', venue: 'Neon Arena, Lower Parel', price: 2499, seats: 600, days: 11, hour: 19 },
  { code: 'COM-102', name: 'Stand-up After Hours', category: 'comedy', venue: 'Laugh Loft, Andheri', price: 399, seats: 90, days: 13, hour: 20 },
  { code: 'SPO-102', name: 'Sunday Football League', category: 'sports', venue: 'Metro Sports Arena, Dadar', price: 349, seats: 240, days: 15, hour: 16 },
  { code: 'THR-102', name: 'A Night of Stories', category: 'theatre', venue: 'Canvas Theatre, Bandra', price: 650, seats: 120, days: 17, hour: 18 },
  { code: 'CNF-102', name: 'Product & Design Forum', category: 'conference', venue: 'Horizon Convention Centre, Powai', price: 1299, seats: 250, days: 19, hour: 10 },
  { code: 'WRK-102', name: 'Pottery and Clay Workshop', category: 'workshop', venue: 'Maker Studio, Juhu', price: 899, seats: 24, days: 21, hour: 11 },
  { code: 'CON-103', name: 'Acoustic Sunset Sessions', category: 'concert', venue: 'Harbour Garden, BKC', price: 899, seats: 220, days: 23, hour: 17 },
  { code: 'COM-103', name: 'Improv Comedy Club', category: 'comedy', venue: 'Stage Room, Khar', price: 299, seats: 75, days: 25, hour: 19 },
  { code: 'SPO-103', name: 'City Badminton Open', category: 'sports', venue: 'Shuttle Sports Hall, Goregaon', price: 199, seats: 160, days: 27, hour: 10 },
  { code: 'THR-103', name: 'Behind the Curtain', category: 'theatre', venue: 'Stage Room, Khar', price: 499, seats: 100, days: 29, hour: 18 },
  { code: 'CNF-103', name: 'Future of Software Conference', category: 'conference', venue: 'Horizon Convention Centre, Powai', price: 1499, seats: 350, days: 31, hour: 9 },
  { code: 'WRK-103', name: 'Street Photography Walk', category: 'workshop', venue: 'Creative Hub, Fort', price: 399, seats: 30, days: 33, hour: 8 },
  { code: 'CON-104', name: 'Indie Soundscape Live', category: 'concert', venue: 'Neon Arena, Lower Parel', price: 1199, seats: 400, days: 35, hour: 19 },
  { code: 'COM-104', name: 'Open Mic Showcase', category: 'comedy', venue: 'Laugh Loft, Andheri', price: 249, seats: 60, days: 37, hour: 19 },
  { code: 'SPO-104', name: 'Basketball All-Stars', category: 'sports', venue: 'Metro Sports Arena, Dadar', price: 599, seats: 300, days: 39, hour: 17 },
  { code: 'THR-104', name: 'The Midnight Play', category: 'theatre', venue: 'Canvas Theatre, Bandra', price: 999, seats: 180, days: 41, hour: 20 },
  { code: 'CNF-104', name: 'Startup Networking Day', category: 'conference', venue: 'Creative Hub, Fort', price: 0, seats: 100, days: 43, hour: 10 },
  { code: 'WRK-104', name: 'Creative Coding Workshop', category: 'workshop', venue: 'Maker Studio, Juhu', price: 699, seats: 45, days: 45, hour: 11 },
];

function futureDate(now: Date, days: number, hour: number): string {
  const istOffsetMs = 330 * 60 * 1000;
  const indiaNow = new Date(now.getTime() + istOffsetMs);

  const targetUtcMs =
    Date.UTC(
      indiaNow.getUTCFullYear(),
      indiaNow.getUTCMonth(),
      indiaNow.getUTCDate() + days,
      hour
    ) - istOffsetMs;

  return new Date(targetUtcMs).toISOString();
}

export function seedEvents(
  db: Database.Database,
  now = new Date()
): { inserted: number; skipped: number } {
  const eventsService = new EventsService(db);
  const checkExisting = db.prepare('SELECT 1 FROM events WHERE UPPER(event_code) = ?');

  return db
    .transaction(() => {
      let inserted = 0;
      let skipped = 0;

      for (const item of catalog) {
        const code = `SAMPLE-${item.code}`;

        if (checkExisting.get(code)) {
          skipped++;
          continue;
        }

        eventsService.createEvent({
          event_code: code,
          name: `Sample: ${item.name}`,
          venue: `${item.venue}, Mumbai`,
          category: item.category,
          date_time: futureDate(now, item.days, item.hour),
          ticket_price: item.price,
          seats_available: item.seats,
        });

        inserted++;
      }

      return { inserted, skipped };
    })
    .immediate();
}

if (require.main === module) {
  dotenv.config();

  const dbPath = path.resolve(process.cwd(), process.env.DATABASE_PATH || './data/eventora.db');
  const db = createDatabase(dbPath);

  try {
    const result = seedEvents(db);
    const upcomingCount = new EventsService(db).listUpcoming().length;

    console.log(
      `Sample events: ${result.inserted} inserted, ${result.skipped} already present (unchanged).`
    );
    console.log(`Database: ${dbPath}`);
    console.log(`Upcoming events: ${upcomingCount}`);
    console.log('No accounts or bookings were created. Listings are fictional assessment samples.');
  } finally {
    db.close();
  }
}