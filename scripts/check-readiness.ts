const origin = process.argv[2];
if (!origin) throw new Error('Provide an origin to check.');

try {
  const response = await fetch(new URL('/readyz', origin));
  if (!response.ok) process.exitCode = 1;
} catch {
  process.exitCode = 1;
}
