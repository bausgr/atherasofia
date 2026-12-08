// Seeds the site content carried over from the old PHP/MySQL site (atherasofia25.sql), with the agreed fixes
// (see README, "Data fixes"), and creates or updates the admin from SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD.
// Content tables are wiped and recreated; news and users are never deleted. Run with: npm run db:seed
import 'dotenv/config';
import { hash } from '@node-rs/argon2';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';

// The seed wipes the site content: never against Production, even from a PC with a Production env file.
if (process.env.NODE_ENV === 'production' || process.env.VERCEL_ENV === 'production') {
  throw new Error('Refusing to seed Production (NODE_ENV or VERCEL_ENV is "production").');
}

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error('DATABASE_URL is not set.');
const adminEmail = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
const adminPassword = process.env.SEED_ADMIN_PASSWORD;
if (!adminEmail || !adminPassword) throw new Error('Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD in .env.');
if (adminPassword.length < 12) throw new Error('SEED_ADMIN_PASSWORD must be at least 12 characters.');

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

type Row = [title: string, hours: number];
const CURRICULA: { title: string; subtitle?: string; courses: Row[] }[] = [
  { title: 'Α΄ Γυμνασίου', courses: [['Μαθηματικά', 2], ['Αρχαία Ελληνικά', 2], ['Νεοελληνική Γλώσσα', 1], ['Φυσική', 1], ['Αρχαία Ελληνικά από μετάφραση', 1]] },
  { title: 'Β΄ Γυμνασίου', courses: [['Μαθηματικά', 2], ['Αρχαία Ελληνικά', 2], ['Αρχαία Ελληνικά από μετάφραση', 1], ['Νεοελληνική Γλώσσα', 1], ['Φυσική', 1], ['Χημεία', 1]] },
  { title: 'Γ΄ Γυμνασίου', courses: [['Μαθηματικά', 2], ['Αρχαία Ελληνικά', 2], ['Αρχαία Ελληνικά από μετάφραση', 1], ['Νεοελληνική Γλώσσα', 1], ['Φυσική', 1], ['Χημεία', 1]] },
  { title: 'Α΄ Λυκείου', courses: [['Άλγεβρα', 2], ['Γεωμετρία', 2], ['Αρχαία Ελληνικά', 3], ['Έκθεση - Έκφραση', 1], ['Φυσική', 2], ['Χημεία', 1]] },
  { title: 'Β΄ Λυκείου', subtitle: 'Ομάδα Ανθρωπιστικών Σπουδών', courses: [['Αρχαία Ελληνικά', 4], ['Λατινικά (προετοιμασία για Γ΄ Λυκείου)', 1], ['Βασικές Αρχές Κοινωνικών Επιστημών', 1]] },
  { title: 'Β΄ Λυκείου', subtitle: 'Μαθήματα Γενικής Παιδείας', courses: [['Έκθεση', 2], ['Άλγεβρα', 2], ['Γεωμετρία', 1], ['Φυσική', 1], ['Αρχαία Ελληνικά', 2], ['Χημεία', 2]] },
  { title: 'Γ΄ Λυκείου', subtitle: 'Ομάδα Ανθρωπιστικών Σπουδών', courses: [['Αρχαία Ελληνικά', 5], ['Έκθεση', 2], ['Ιστορία', 2], ['Λατινικά (επιλογής)', 3], ['Βιολογία (επιλογής)', 2], ['Μαθηματικά & Στοιχεία Στατιστικής (επιλογής)', 2]] },
  { title: 'Γ΄ Λυκείου', subtitle: 'Ομάδα Θετικών Σπουδών', courses: [['Φυσική', 4], ['Χημεία', 3], ['Έκθεση', 2], ['Μαθηματικά (επιλογής)', 2], ['Βιολογία (επιλογής)', 2], ['Ιστορία (επιλογής)', 2], ['Μαθηματικά Προσανατολισμού', 4]] },
  { title: 'Γ΄ Λυκείου', subtitle: 'Ομάδα Οικονομίας & Πληροφορικής', courses: [['Μαθηματικά (επιλογής)', 4], ['ΑΕΠΠ', 2], ['Έκθεση', 2], ['ΑΟΘ (επιλογής)', 2], ['Βιολογία (επιλογής)', 2], ['Ιστορία Γ.Π. (επιλογής)', 2]] },
];

const SERVICES: { title: string; fileUrl: string | null }[] = [
  { title: 'Συμπλήρωση μηχανογραφικού', fileUrl: '/legacy/pdf/protypa.pdf' },
  { title: 'Προετοιμασία για εισαγωγή σε πρότυπα σχολεία', fileUrl: '/legacy/pdf/protypa.pdf' },
  { title: 'Προετοιμασία για μαθητικούς διαγωνισμούς', fileUrl: '/legacy/pdf/protypa.pdf' },
  { title: 'Μαθησιακές δυσκολίες', fileUrl: null },
];

const GALLERY = [
  'IMG-02dc6517009ee9a910fa819a17744776-V.jpg',
  'IMG-02954c549cf0f82555ee8a2046bf0664-V.jpg',
  'img5.jpg',
  'IMG-bf9b3d8d463b40699b067042a8c384fc-V.jpg',
  'IMG-e3a833b9a8c96f23abd122d9b0c713b8-V.jpg',
  'IMG-f37c78bca996c45e4e831b263635d5d1-V.jpg',
];

async function main() {
  await prisma.course.deleteMany();
  await prisma.curriculum.deleteMany();
  await prisma.service.deleteMany();
  await prisma.galleryImage.deleteMany();

  for (const [i, c] of CURRICULA.entries()) {
    await prisma.curriculum.create({
      data: {
        title: c.title,
        subtitle: c.subtitle ?? null,
        order: i + 1,
        courses: { create: c.courses.map(([title, hours], j) => ({ title, hours, order: j + 1 })) },
      },
    });
  }
  await prisma.service.createMany({ data: SERVICES.map((s, i) => ({ ...s, order: i + 1 })) });
  await prisma.galleryImage.createMany({
    data: GALLERY.map((file, i) => ({
      alt: `Χώροι του φροντιστηρίου Αθέρα Σοφία, φωτογραφία ${i + 1}`,
      imageUrl: `/legacy/gallery/${file}`,
      order: i + 1,
    })),
  });

  // The admin: created once; its password is reset to SEED_ADMIN_PASSWORD on every run. Other users stay.
  const passwordHash = await hash(adminPassword!);
  await prisma.user.upsert({
    where: { email: adminEmail! },
    create: { name: 'Διαχειριστής', email: adminEmail!, passwordHash, role: 'ADMIN' },
    update: { passwordHash, role: 'ADMIN', status: 'ACTIVE' },
  });

  const courses = CURRICULA.reduce((n, c) => n + c.courses.length, 0);
  console.log(`Seeded ${CURRICULA.length} classes, ${courses} courses, ${SERVICES.length} services, ${GALLERY.length} photos; admin ${adminEmail}.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
