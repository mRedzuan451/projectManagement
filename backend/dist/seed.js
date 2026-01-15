import { connectDb } from './config/db.js';
async function main() {
    await connectDb();
    // TODO: implement seed data insertion
    // eslint-disable-next-line no-console
    console.log('seed: TODO');
    process.exit(0);
}
main().catch((err) => {
    // eslint-disable-next-line no-console
    console.error(err);
    process.exit(1);
});
