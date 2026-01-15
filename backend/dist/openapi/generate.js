import swaggerJSDoc from 'swagger-jsdoc';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
const openapi = swaggerJSDoc({
    definition: {
        openapi: '3.0.0',
        info: {
            title: 'Progress Management API',
            version: '0.1.0'
        },
        servers: [{ url: '/api' }]
    },
    apis: []
});
const outPath = resolve(process.cwd(), 'openapi', 'generated.json');
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify(openapi, null, 2), 'utf-8');
// eslint-disable-next-line no-console
console.log(`openapi generated at ${outPath}`);
