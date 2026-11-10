/**
 * Database command-line tasks.
 *
 *   node src/database/cli.js migrate      apply pending migrations
 *   node src/database/cli.js status       list migrations and whether they are applied
 *   node src/database/cli.js seed         load demo data (only into an empty catalogue)
 *   node src/database/cli.js seed-admin   create the first admin from ADMIN_EMAIL/ADMIN_PASSWORD
 */
import { ensureInitialAdmin } from '../modules/auth/auth.service.js';
import { migrationStatus, runMigrations } from './migrator.js';
import { closePool } from './pool.js';
import { seedDemoData } from './seeds/demo-data.js';

const commands = {
  async migrate() {
    const applied = await runMigrations();
    console.log(applied ? `Applied ${applied} migration(s).` : 'Database is up to date.');
  },
  async status() {
    const rows = await migrationStatus();
    for (const row of rows) {
      const state = row.modified ? 'MODIFIED' : row.applied ? 'applied ' : 'pending ';
      console.log(`${state}  ${row.name}${row.appliedAt ? `  (${new Date(row.appliedAt).toISOString()})` : ''}`);
    }
  },
  async seed() {
    await runMigrations();
    const seeded = await seedDemoData();
    console.log(seeded ? 'Demo data inserted.' : 'Catalogue is not empty — demo data skipped.');
  },
  async 'seed-admin'() {
    await runMigrations();
    const created = await ensureInitialAdmin();
    console.log(created ? 'Administrator created.' : 'An administrator already exists (or ADMIN_* is not set).');
  },
};

const name = process.argv[2];
const command = commands[name];

if (!command) {
  console.error(`Usage: node src/database/cli.js <${Object.keys(commands).join('|')}>`);
  process.exit(1);
}

try {
  await command();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await closePool();
}
