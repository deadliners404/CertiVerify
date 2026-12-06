// Prints where the app looks for .env and what it actually loaded.
// Never prints the secret itself — only its length.
// Run from the server folder: npm run doctor
import { env, envFile, envFileExists, envFileCandidates } from '../config/env.js';

const mask = (value) => (value ? `${value.slice(0, 4)}…${value.slice(-2)} (${value.length} chars)` : '(empty)');

console.log('\n  CertiVerify environment check\n');
console.log(`  .env found          ${envFileExists ? 'YES' : 'NO'}`);
console.log(`  .env path           ${envFile || '(none)'}`);
if (!envFileExists) {
  console.log('  looked at:');
  for (const file of envFileCandidates) console.log(`      ${file}`);
}
console.log('');
console.log(`  NODE_ENV            ${env.nodeEnv}`);
console.log(`  PORT                ${env.port}`);
console.log(`  MONGODB_URI         ${env.mongoUri ? 'set (persistent database)' : 'empty (in-memory database)'}`);
console.log(`  JWT_SECRET          ${env.jwtSecret ? 'set' : 'empty (a random development secret will be used)'}`);
console.log('');
console.log('  AI');
console.log(`  AI_CLOUD_ENABLED    ${env.ai.cloudEnabled}`);
console.log(`  AI_CLOUD_PROVIDER   ${env.ai.cloudProvider}`);
console.log(`  AI_CLOUD_MODEL      ${env.ai.cloudModel || '(provider default)'}`);
console.log(`  AI_CLOUD_KEY        ${mask(env.ai.cloudKey)}`);
console.log(`  AI_OCR_ENABLED      ${env.ai.ocrEnabled}`);
console.log('');
console.log(`  cloud layer active  ${env.ai.cloudEnabled && env.ai.cloudKey ? 'YES — answers will come from the model' : 'NO — the local engine answers'}`);
if (env.ai.cloudEnabled && !env.ai.cloudKey) {
  console.log('\n  AI_CLOUD_ENABLED is true but AI_CLOUD_KEY is empty.');
}
console.log('');
process.exit(0);
