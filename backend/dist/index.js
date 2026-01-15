import { createApp } from './app.js';
import { env } from './config/env.js';
import { connectDb } from './config/db.js';
async function main() {
    await connectDb();
    const app = createApp();
    app.listen(env.PORT, () => {
        console.log(`backend listening on :${env.PORT}`);
    });
}
main().catch((err) => {
    console.error(err);
    process.exit(1);
});
