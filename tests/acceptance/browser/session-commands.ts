import { expect, type Page } from '@playwright/test';
import { apiEndpoint } from '../../../packages/ui/src/site/api-client.ts';
import { expandPath } from '@fractalsynapse/treeseed/web/paths';

export async function sessionCommands(page: Page) {
  const csrf = await page.locator('input[name=csrf]').inputValue();
  const location = (operation: string, params: Record<string, string>) => expandPath(apiEndpoint(operation), params);
  const read = async (operation: string, params = {}, query = new URLSearchParams()) => {
    const path = location(operation, params);
    const response = await page.request.get(query.size ? `${path}?${query}` : path);
    expect(response.status(), operation).toBe(200);
    return response.json();
  };
  const write = async (operation: string, data: object, params = {}, status = 200, method = 'POST') => {
    const response = await page.request.fetch(location(operation, params), {
      method, headers: { 'X-CSRF-Token': csrf, 'Idempotency-Key': crypto.randomUUID() }, data,
    });
    expect(response.status(), `${operation} ${await response.text()}`).toBe(status);
    return response.json();
  };
  return { page, read, write };
}
