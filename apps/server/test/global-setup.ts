import { runMigrations } from '@kosgames/db';
import {
  createDatabase,
  dropDatabase,
  startTestPostgres,
  uniqueDatabaseName,
} from '@kosgames/db/testing';
import type { TestProject } from 'vitest/node';

declare module 'vitest' {
  export interface ProvidedContext {
    pgAdminUrl: string;
    templateDatabase: string;
  }
}

/**
 * Starts (or connects to) a real PostgreSQL server and builds a migrated template
 * database once. Each test file clones it into its own database.
 */
export default async function setup(project: TestProject) {
  const server = await startTestPostgres();
  const templateDatabase = uniqueDatabaseName('kosgames_template');
  const templateUrl = await createDatabase(server.adminUrl, templateDatabase);
  await runMigrations(templateUrl);

  project.provide('pgAdminUrl', server.adminUrl);
  project.provide('templateDatabase', templateDatabase);

  return async () => {
    await dropDatabase(server.adminUrl, templateDatabase);
    await server.stop();
  };
}
