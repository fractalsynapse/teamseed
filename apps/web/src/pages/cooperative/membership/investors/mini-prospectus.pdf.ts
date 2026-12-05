import type { APIRoute } from 'astro';
import { fetchOperation } from '../../../../api-client.ts';

export const GET: APIRoute = ({ request }) => fetchOperation(request, 'downloadInvestorProspectus');
