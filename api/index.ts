// Vercel serverless entry point — the whole Express app (all /api/* routes) runs
// as a single Fluid-compute function. See vercel.json for the routing rules.
import { app } from '../app.ts';

export default app;
